import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.RPT_BROWSER || undefined,
});
try {
  const page = await browser.newPage({ offline: true });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const times = [];
  for (let i = 0; i < 5; i++) {
    await page.goto(pathToFileURL("dist/rpt.html").href);
    assert.equal(await page.locator(".node").count(), 3);
    times.push(
      await page.evaluate(
        () => performance.getEntriesByType("navigation")[0].loadEventEnd,
      ),
    );
  }
  console.log("Median navigation to load (ms)", times.sort((a, b) => a - b)[2]);
  await page.click("#action");
  await page.fill("#address", "192.168.1.37/24");
  await page.click("#save");
  await page.click("#action");
  await page.getByText("Reply from 192.168.1.37", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
