"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { crc32Buffer, buildZipName, categorizeMediaFolder, createStreamingZip } = require("../lib/zip");
const { buildFfmpegMp3Args, convertFileToMp3 } = require("../lib/converter");
const { buildStatusFilter, ffprobeMedia, convertStatus } = require("../lib/whatsapp");

test("ZIP writer creates valid UTF-8 STORE archive passing unzip -t (standard and ZIP64)", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-ultra-zip-"));
  try {
    const vidFile = path.join(tmpDir, "clip.mp4");
    const imgFile = path.join(tmpDir, "avatar.jpg");
    fs.writeFileSync(vidFile, Buffer.from("fake-mp4-content-12345"));
    fs.writeFileSync(imgFile, Buffer.from("fake-jpg-content-67890"));

    assert.equal(crc32Buffer(Buffer.from("123456789")), 0xcbf43926);
    assert.equal(categorizeMediaFolder("a.mp4"), "videos");
    assert.equal(categorizeMediaFolder("a.jpg"), "images");
    assert.equal(categorizeMediaFolder("a.mp3"), "audio");
    assert.match(buildZipName("tiktok", "user1", "reposts", new Date("2026-12-30T00:00:00Z")), /^tiktok_user1_reposts_2026-12-30\.zip$/);

    const stdZip = path.join(tmpDir, "standard.zip");
    await createStreamingZip(stdZip, [
      { zipPath: "videos/Azərbaycan klip.mp4", filePath: vidFile },
      { zipPath: "images/avatar.jpg", filePath: imgFile },
      { zipPath: "manifest.json", buffer: Buffer.from('[{"status":"completed"}]', "utf8") },
    ]);
    assert.equal(fs.existsSync(stdZip), true);
    assert.equal(fs.existsSync(`${stdZip}.tmp`), false);

    // Verify with system unzip -t
    const outStd = execFileSync("unzip", ["-t", stdZip], { encoding: "utf8" });
    assert.match(outStd, /No errors detected/i);

    // Also verify ZIP64 mode passes unzip -t
    const z64Zip = path.join(tmpDir, "zip64.zip");
    await createStreamingZip(
      z64Zip,
      [
        { zipPath: "videos/clip.mp4", filePath: vidFile },
        { zipPath: "manifest.json", buffer: Buffer.from("[]", "utf8") },
      ],
      { forceZip64: true }
    );
    const out64 = execFileSync("unzip", ["-t", z64Zip], { encoding: "utf8" });
    assert.match(out64, /No errors detected/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("MP3 converter builds safe ffmpeg args, converts audio, and reports clear error on silent video", async () => {
  const args = buildFfmpegMp3Args({
    inputPath: "/tmp/in.mp4",
    outputPath: "/tmp/out.mp3",
    bitrate: "320",
    title: "Test Track",
    artist: "Tester",
  });

  test("WhatsApp 3-minute status becomes two sequential 1080x1920 MP4 parts under 16 MB", async () => {
    const blurFilter = buildStatusFilter(1080, 1920, "blur");
    assert.match(blurFilter, /1080:1920/);
    assert.match(buildStatusFilter(1080, 1920, "black"), /pad=1080:1920/);
    assert.match(buildStatusFilter(1080, 1920, "crop"), /crop=1080:1920/);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-ultra-whatsapp-"));
    try {
      const source = path.join(tmpDir, "source.mp4");
      execFileSync("ffmpeg", [
        "-y",
        "-f", "lavfi", "-i", "testsrc2=size=64x64:rate=30",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=180",
        "-t", "180",
        "-pix_fmt", "yuv420p",
        source,
      ], { stdio: "ignore", timeout: 180000 });

      const outputDir = path.join(tmpDir, "status");
      const result = await convertStatus(source, outputDir, {
        fitMode: "black",
        maxSeconds: 90,
        maxBytes: 16 * 1024 * 1024,
      });

      assert.equal(result.parts.length, 2);
      for (const part of result.parts) {
        assert.equal(fs.existsSync(part.filePath), true);
        assert.ok(part.fileSize < 16 * 1024 * 1024);
        assert.ok(part.duration <= 90.05);
        const probe = await ffprobeMedia(part.filePath);
        assert.equal(probe.width, 1080);
        assert.equal(probe.height, 1920);
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, { timeout: 600000 });
  assert.ok(args.includes("320k"));
  assert.ok(args.includes("title=Test Track"));
  assert.ok(args.includes("artist=Tester"));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yt-ultra-mp3-"));
  try {
    // Generate a 1-second video with audio using ffmpeg
    const withAudio = path.join(tmpDir, "with_audio.mp4");
    execFileSync("ffmpeg", [
      "-y",
      "-f", "lavfi", "-i", "color=c=black:s=64x64:d=1",
      "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
      "-shortest",
      withAudio,
    ], { stdio: "ignore" });

    const outMp3 = path.join(tmpDir, "converted.mp3");
    const convRes = await convertFileToMp3({
      inputPath: withAudio,
      outputPath: outMp3,
      bitrate: "192",
      title: "Tone",
      artist: "Bot",
    });
    assert.equal(convRes.ok, true);
    assert.ok(convRes.fileSize > 100);

    // Generate a 1-second video WITHOUT audio
    const noAudio = path.join(tmpDir, "no_audio.mp4");
    execFileSync("ffmpeg", [
      "-y",
      "-f", "lavfi", "-i", "color=c=black:s=64x64:d=1",
      "-an",
      noAudio,
    ], { stdio: "ignore" });

    await assert.rejects(
      () => convertFileToMp3({ inputPath: noAudio, outputPath: path.join(tmpDir, "fail.mp3") }),
      /səs axını yoxdur/i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
