/*
 * 通用反向代理。
 *
 * /api/v0 与 /api/proxy-request 都走这里：把请求原样透传给上游、把响应流式回吐，
 * 同时往实时日志里记一条 kind=upstream 的记录（拓扑图据此画「上游 API」节点）。
 */
const axios = require('axios');
const { pushLiveLog } = require('./live-log.cjs');
const { UPSTREAM_USER_AGENT } = require('./config.cjs');
const {
  UPSTREAM_TIMEOUT_MS,
  API_STREAM_IDLE_MS,
  API_STREAM_MAX_MS,
  PROXY_QUEUE_WAIT_MS,
  proxyGate,
  attachStreamGuards,
  isUpstreamTimeoutError
} = require('./upstream-http.cjs');

// 这些头由 axios / Node 自己管理，不能原样转发给上游
const PROXY_HOP_BY_HOP_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'content-length', // Let axios handle it
  'content-type',   // Let axios set it based on data
]);

const createProxy = (target, pathRewrite) => async (req, res) => {
  let url = req.originalUrl;
  if (pathRewrite) {
    url = pathRewrite(url);
  }
  const fullUrl = `${target}${url}`;
  const startedAt = Date.now();

  // 并发闸门：等不到名额就直接 503，避免请求堆在本地
  const release = await proxyGate.acquire(PROXY_QUEUE_WAIT_MS);
  if (!release) {
    pushLiveLog('warn', `上游代理繁忙，已拒绝 ${req.method} ${url}`, { kind: 'upstream', path: url });
    return res.status(503).json({ error: '服务繁忙，请稍后重试', code: 'proxy_busy' });
  }
  let released = false;
  const releaseOnce = () => {
    if (released) return;
    released = true;
    release();
  };
  // 排队期间客户端可能已断开：那时 'close' 早发过，名额会漏掉
  if (res.writableEnded || res.destroyed) {
    releaseOnce();
    return;
  }
  // 名额占到请求彻底结束：流式响应很久，axios 返回时就释放等于没限流
  res.on('close', releaseOnce);

  try {
    // 透传客户端请求头，但 UA 除外 —— 见下面
    const headers = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (PROXY_HOP_BY_HOP_HEADERS.has(key.toLowerCase())) continue;
      headers[key] = value;
    }
    /*
     * UA 一律换成我们自己的标识，不透传访客的浏览器 UA。
     * 上游规定调用 API 必须带 user_agent 且格式为「应用包名/版本号」，
     * 用访客的浏览器 UA 既不符合格式，也让上游分不清到底是哪个应用在调接口。
     */
    headers['user-agent'] = UPSTREAM_USER_AGENT;
    
    const config = {
      method: req.method,
      url: fullUrl,
      headers,
      data: (req.method === 'GET' || req.method === 'HEAD') ? undefined : req.body,
      responseType: 'stream',
      // 建连 + 等响应头；响应体由 attachStreamGuards 管
      timeout: UPSTREAM_TIMEOUT_MS,
      validateStatus: () => true // Handle all status codes manually
    };
    
    const response = await axios(config);
    
    res.status(response.status);
    Object.keys(response.headers).forEach(key => {
      res.setHeader(key, response.headers[key]);
    });

    // 记录一次真实的上游调用（开发/生产都走 Node 代理时才可见）
    const upstreamMs = Date.now() - startedAt;
    pushLiveLog(response.status >= 500 ? 'error' : response.status >= 400 ? 'warn' : 'info',
      // 「上游」不再写进文本里，前端按 kind === 'upstream' 渲染成同款小标签，和「慢」保持一致
      `${req.method} ${url} → ${response.status} · ${upstreamMs}ms`,
      { kind: 'upstream', method: req.method, path: url, status: response.status, ms: upstreamMs }
    );

    // 三道闸：客户端断开即掐断上游、空闲超时、总时长上限
    const guard = attachStreamGuards(response, res, {
      idleMs: API_STREAM_IDLE_MS,
      maxMs: API_STREAM_MAX_MS,
      label: '上游代理',
      onAbort: (reason) => pushLiveLog('warn', `上游代理已中断 ${req.method} ${url}：${reason}`, { kind: 'upstream', path: url })
    });

    response.data.on('error', (error) => {
      // 护栏掐断时已记过日志，不重复打印
      if (guard.aborted) return;
      pushLiveLog('warn', `上游响应中断 ${req.method} ${url}：${error.message}`, { kind: 'upstream', path: url });
      try {
        if (!res.writableEnded) res.destroy();
      } catch {
        /* 客户端已经没了 */
      }
    });

    response.data.pipe(res);
  } catch (error) {
    releaseOnce();
    // 只走 pushLiveLog：它会把「上游代理失败 …」同时送到后台面板和终端，
    // 不再单独 console.error，否则同一件事会打印两遍
    pushLiveLog('error', `上游代理失败 ${req.method} ${url}：${error.message}`, { kind: 'upstream' });
    if (!res.headersSent) {
      // 只回通用文案：error.message 里通常带着上游主机名/IP，细节已进实时日志
      const timedOut = isUpstreamTimeoutError(error);
      res.status(timedOut ? 504 : 502).json({
        error: timedOut ? '上游请求超时，请稍后重试' : '上游服务暂时不可用，请稍后重试',
        code: timedOut ? 'upstream_timeout' : 'upstream_network'
      });
    }
  }
};

module.exports = { PROXY_HOP_BY_HOP_HEADERS, createProxy };
