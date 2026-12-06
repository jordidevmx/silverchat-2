import { launchBrowser } from "./tests/lib/browser.mjs";

const url = process.argv[2] ?? "https://silverchat.online";
const browser = await launchBrowser();
const context = await browser.newContext({
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  locale: "es-ES",
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const requests = [];
page.on("request", (req) => {
  const u = req.url();
  if (/netlify|badge|nf_|netlify\.com|netlify\.app/i.test(u)) requests.push(u);
});
const responses = [];
page.on("response", async (res) => {
  const u = res.url();
  if (/netlify|badge/i.test(u)) responses.push(`${res.status()} ${u}`);
});
await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.log("goto:", e.message));
await page.waitForTimeout(8000);
const info = await page.evaluate(() => {
  const scripts = [...document.querySelectorAll("script")].map((s) => s.src || `<inline:${(s.textContent || "").slice(0, 40)}>`);
  const matches = [...document.querySelectorAll("body *")]
    .filter((el) => {
      const html = el.outerHTML || "";
      const id = el.id || "";
      const cls = typeof el.className === "string" ? el.className : "";
      return /netlify|badge/i.test(id + " " + cls + " " + html.slice(0, 300));
    })
    .slice(0, 20)
    .map((el) => ({ tag: el.tagName, id: el.id, cls: String(el.className).slice(0, 120), text: (el.textContent || "").trim().slice(0, 160) }));
  const storage = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (/netlify|badge|nf_/i.test(k)) storage[k] = String(localStorage.getItem(k)).slice(0, 200);
  }
  return { scripts, matches, storage, bodyText: (document.body.innerText || "").slice(0, 400) };
});
console.log(JSON.stringify({ url, requests, responses, ...info }, null, 2));
await browser.close();
