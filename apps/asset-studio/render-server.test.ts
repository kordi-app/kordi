import { describe, expect, it } from "vitest";
import { triangleGlb } from "./e2e/triangle-glb";
import { inspectGlb } from "./inspect-glb";
import { renderArguments } from "./render-server";

describe("local studio render requests", () => {
  const url = "/render?light=dusk&yaw=-52&pitch=9&background=transparent";
  it("passes only the bounded camera and studio settings to Blender", () => {
    expect(renderArguments(url + "&file=/tmp/file")).toEqual(["dusk", "-52", "9", "transparent"]);
  });
  it.each([["dusk", "other"], ["-52", "181"], ["-52", "NaN"], ["9", "76"], ["9", "-29"],
    ["transparent", "file"], ["pitch=9", ""]])("rejects invalid %s settings (%s)", (a, b) => {
    expect(renderArguments(url.replace(a, b))).toBeNull();
  });
  it("checks a GLB at its real buffer offset and rejects external dependencies", () => {
    const glb = triangleGlb();
    const bytes = Buffer.concat([Buffer.alloc(9), glb]).subarray(9);
    expect(() => inspectGlb(bytes)).not.toThrow();
    const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
    json.images = [{ uri: "external.png" }];
    const src = JSON.stringify(json);
    const data = Buffer.from(src.padEnd(Math.ceil(src.length / 4) * 4));
    const file = Buffer.concat([glb.subarray(0, 20), data, glb.subarray(20 + glb.readUInt32LE(12))]);
    file.writeUInt32LE(file.length, 8);
    file.writeUInt32LE(data.length, 12);
    expect(() => inspectGlb(file)).toThrow(/Embed/);
  });
});
