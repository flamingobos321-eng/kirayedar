import { Router, json } from "express";
import { rateLimit } from "express-rate-limit";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  initializeLockedRecovery, operatorAuthorized, runRecoveryRead,
} from "../lib/recoveryOperator";

export const recoveryOperatorRouter = Router();

recoveryOperatorRouter.use((req, res, next) => {
  res.set({
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
  });
  // Be invisible unless a deliberately configured production-only credential
  // exists. Never accept credentials in cookies or a URL.
  if (process.env.REPLIT_DEPLOYMENT !== "1" ||
      process.env.NODE_ENV !== "production" ||
      !process.env.RECOVERY_OPERATOR_TOKEN ||
      process.env.RECOVERY_OPERATOR_TOKEN.length < 32 ||
      process.env.RECOVERY_OPERATOR_TOKEN.length > 512) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  next();
});
recoveryOperatorRouter.use(rateLimit({
  windowMs: 15 * 60_000, limit: 30,
  standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "Too many maintenance requests." },
}));
// Static operator console only: it receives no customer records and holds the
// bearer solely in the submitted request, never a URL, cookie or browser store.
recoveryOperatorRouter.get("/", (_req, res) => {
  const nonce = randomBytes(16).toString("base64");
  res.set({
    "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    "X-Robots-Tag": "noindex, nofollow",
  }).type("html").send(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>My Kirayedar · Restricted recovery</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:660px;margin:40px auto;padding:0 20px;color:#193733;background:#faf9f6}
h1{line-height:1.2}label{display:block;margin:18px 0;font-weight:600}
input,select,button{box-sizing:border-box;font:inherit;width:100%;padding:11px;margin-top:6px;border:1px solid #778d86;border-radius:6px;background:white;color:#193733}
button{background:#193733;color:white;cursor:pointer}button:disabled{opacity:.6;cursor:wait}
pre{padding:16px;white-space:pre-wrap;overflow-wrap:anywhere;background:#e9eeeb;border-radius:6px}
.note{padding:12px;border-left:4px solid #a65f3d;background:#f9ede5}
</style>
<main><h1>Restricted recovery checks</h1>
<p class="note">The customer service remains locked. This console cannot replay deletions, verify backup history, or open customer access. Never enter the credential in chat.</p>
<form id="checks" autocomplete="off">
<label>Dedicated operator credential<input id="credential" type="password" required minlength="32" maxlength="512" autocomplete="off"></label>
<label>Action<select id="action"><option value="status">Check status</option><option value="inspect">Inspect storage metadata</option><option value="digest">Witness ledger digest</option><option value="initialize-locked">Initialize locked control</option></select></label>
<div id="approval" hidden><label>Production target fingerprint<input id="target" spellcheck="false" autocomplete="off"></label><label>Owner approval reference<input id="reference" maxlength="512" autocomplete="off"></label></div>
<button id="submit" type="submit">Run check</button></form>
<h2>Result</h2><pre id="result" role="status" aria-live="polite">No check run yet.</pre></main>
<script nonce="${nonce}">
const form=document.getElementById('checks'),action=document.getElementById('action'),details=document.getElementById('approval'),result=document.getElementById('result'),submit=document.getElementById('submit');
action.addEventListener('change',()=>{details.hidden=action.value!=='initialize-locked'});
form.addEventListener('submit',async event=>{
  event.preventDefault();submit.disabled=true;result.textContent='Checking…';
  const credential=document.getElementById('credential');
  const key=credential.value;credential.value='';
  const body=action.value==='initialize-locked'?{targetFingerprint:document.getElementById('target').value,approvalRef:document.getElementById('reference').value}:{};
  try{
    const response=await fetch('/api/operator/recovery/'+action.value,{method:'POST',
      credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify(body)});
    const payload=await response.json();result.textContent=JSON.stringify({httpStatus:response.status,...payload},null,2);
  }catch{result.textContent='Request failed. Customer access remains locked.'}
  finally{submit.disabled=false}
});
</script></html>`);
});
recoveryOperatorRouter.use((req, res, next) => {
  if (!operatorAuthorized(req.get("authorization"), process.env)) {
    req.log.warn({ action: "recovery-operator", result: "denied" }, "Recovery operator request denied");
    res.status(401).json({ error: "Not authorized." });
    return;
  }
  next();
});
recoveryOperatorRouter.use(json({ limit: "2kb", inflate: false }));
recoveryOperatorRouter.post("/:action", async (req, res) => {
  const readAction = z.enum(["status", "inspect", "digest"]).safeParse(req.params.action);
  const empty = z.object({}).strict();
  const lockBody = z.object({
    targetFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    approvalRef: z.string().trim().min(1).max(512),
  }).strict();
  const body = readAction.success ? empty.safeParse(req.body) :
    req.params.action === "initialize-locked" ? lockBody.safeParse(req.body) : null;
  if (!body?.success) {
    res.status(400).json({ error: "Invalid recovery operation or request." });
    return;
  }
  try {
    const result = readAction.success ?
      await runRecoveryRead(readAction.data) :
      await initializeLockedRecovery(body.data.targetFingerprint, body.data.approvalRef);
    req.log.info({ action: req.params.action, result: "completed" }, "Recovery operator request");
    res.json(result);
  } catch {
    req.log.warn({ action: req.params.action, result: "failed" }, "Recovery operator request failed");
    // No provider errors, private paths, identifiers or secret values leave the API.
    res.status(503).json({ error: "Recovery operation unavailable; control remains restricted." });
  }
});
