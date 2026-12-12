// Run with node from the client root. Render the same isolated components as
// the equipment preview, including the animated crowns at a fixed pose.
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "vite";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
// --review writes four-angle and layered fit sheets outside the public assets.
const review = process.argv.includes("--review");
const [{output}] = await build({
  resolve:{alias:{"@":resolve("src")}}, configFile:false, define:{"process.env.NODE_ENV":JSON.stringify("production")}, publicDir:false, esbuild:{jsx:"automatic"},
  build:{write:false, lib:{entry:review ? "scripts/wardrobe-review.jsx" : "scripts/wardrobe-icons.jsx",formats:["iife"],name:"Icons"}},
});
const directory = review ? "test-results/wardrobe-review" : "public/world/wardrobe/icons";
await mkdir(directory,{recursive:true});
const browser = await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try {
  const page = await browser.newPage({viewport:{width:1024,height:review ? 256 : 1024}});
  page.on("pageerror", e=>console.error(e));
  await page.route("**/*", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({contentType:"text/html",body:'<body style="margin:0"><div id="app" style="height:100vh"></div></body>'});
    if (!/^\/world\/wardrobe\/[a-z-]+\.glb$/.test(path)) return route.abort();
    return route.fulfill({path:resolve("public"+path)});
  });
  await page.goto("http://icons.local/");
  await page.addScriptTag({content:output[0].code});
  for (const id of await page.evaluate(()=>window.catalogue)) {
    console.log(id);
    const image = await page.evaluate(id=>Promise.race([window.portrait(id),new Promise((_, reject)=>setTimeout(()=>reject(Error(id)),15000))]),id);
    const shot = sharp(Buffer.from(image.split(",")[1],"base64"));
    if (review) {
      await shot.flatten({background:"#8b9ca9"}).png().toFile(directory+"/"+id+".png");
      continue;
    }
    const cropped = await shot.trim({threshold:3}).png().toBuffer();
    await sharp(cropped).resize(192,192,{fit:"contain",background:"#0000"}).webp({quality:94,alphaQuality:100}).toFile(directory+"/"+id+".webp");
  }
} finally {
  await browser.close();
}
