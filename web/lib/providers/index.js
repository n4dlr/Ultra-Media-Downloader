"use strict";

const youtube = require("./youtube");
const tiktok = require("./tiktok");
const instagram = require("./instagram");

const PROVIDERS = [youtube, tiktok, instagram];

function registerProvider(provider) {
  if (!provider || !provider.id) return;
  const idx = PROVIDERS.findIndex((p) => p.id === provider.id);
  if (idx >= 0) PROVIDERS[idx] = provider;
  else PROVIDERS.push(provider);
}

function getProvider(id) {
  return PROVIDERS.find((p) => p.id === id) || null;
}

function resolveProvider(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return null;
  for (const p of PROVIDERS) {
    if (p.match(rawUrl)) return p;
  }
  return null;
}

function validateAnyUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return { ok: false, error: "Link daxil edin." };
  }
  const provider = resolveProvider(rawUrl);
  if (!provider) {
    return {
      ok: false,
      error: "Dəstəklənməyən platforma. YouTube, TikTok və ya Instagram linki daxil edin.",
    };
  }
  const res = provider.validate(rawUrl);
  if (!res.ok) return res;
  return {
    ...res,
    platform: provider.id,
    type: provider.detectType(res.url),
    provider,
  };
}

module.exports = {
  PROVIDERS,
  registerProvider,
  getProvider,
  resolveProvider,
  validateAnyUrl,
};
