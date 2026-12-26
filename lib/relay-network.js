'use strict';
const LOCAL_HOST=/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const TAILSCALE_HOST=/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.ts\.net(?::443)?$/i;
function loopback(req){return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);}
function proxyHints(req){return ['tailscale-user-login','tailscale-user-name','x-forwarded-for','x-forwarded-proto','x-forwarded-host','forwarded'].some(k=>req.headers[k]!==undefined);}
function isLocal(req){return loopback(req)&&!proxyHints(req)&&LOCAL_HOST.test(req.headers.host||'');}
function proxyOrigin(req,bindHost){
  // Trust identity only when the app listens exclusively on loopback. Serve strips
  // caller-supplied Tailscale identity headers; Funnel does not add them.
  if(!['127.0.0.1','::1','localhost'].includes(bindHost)||!loopback(req))return null;
  if(typeof req.headers['tailscale-user-login']!=='string'||!req.headers['tailscale-user-login'].trim())return null;
  if(req.headers['x-forwarded-proto']!==undefined&&req.headers['x-forwarded-proto']!=='https')return null;
  const candidates=[req.headers['x-forwarded-host'],req.headers.host];
  for(const host of candidates){if(typeof host==='string'&&TAILSCALE_HOST.test(host))return new URL('https://'+host).origin;}
  return null;
}
function requestAllowed(req,bindHost){if(proxyHints(req))return !!proxyOrigin(req,bindHost);if(loopback(req))return isLocal(req);return !TAILSCALE_HOST.test(req.headers.host||'');}
function expectedOrigin(req,bindHost,tls){const proxy=proxyOrigin(req,bindHost);if(proxy)return proxy;try{const h=req.headers.host;if(typeof h!=='string'||!h||/[\s\/@?#\\]/.test(h))return null;return new URL((tls?'https':'http')+'://'+h).origin;}catch{return null;}}
function secureRequest(req,bindHost,tls){return tls||!!proxyOrigin(req,bindHost);}
module.exports={isLocal,proxyOrigin,requestAllowed,expectedOrigin,secureRequest};
