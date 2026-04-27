import { Router, type IRouter, type Response } from "express";
import { z } from "zod";

import { AppStateInputError, createAppStateService } from "../lib/app-state";

const stateServicePromise = createAppStateService();
const router: IRouter = Router();
const installHeaderSchema = z.object({
  "x-install-id": z.string().trim().min(1),
});
const updateSettingsBodySchema = z
  .object({
    dnsBlocking: z.boolean().optional(),
    keywordFiltering: z.boolean().optional(),
    imageDetection: z.boolean().optional(),
    appBlocking: z.boolean().optional(),
    safeBrowser: z.boolean().optional(),
    appearanceMode: z.enum(["system", "light", "dark"]).optional(),
  })
  .strict();
const updateFocusBodySchema = z
  .object({
    active: z.boolean().optional(),
    startTime: z.number().nullable().optional(),
    duration: z.number().optional(),
    blockedApps: z.array(z.string()).optional(),
  })
  .strict();
const recordBlockEventBodySchema = z
  .object({
    type: z.enum(["website", "search", "image", "app"]),
    item: z.string(),
    reason: z.string(),
  })
  .strict();
const linkAccountabilityPartnerBodySchema = z.object({
  name: z.string().trim().min(1),
  contact: z.string().trim().min(1),
});

function parseInstallId(raw: unknown) {
  return typeof raw === "string" ? raw.trim() : "";
}

function validateHeaders(rawInstallId: unknown) {
  const parsed = installHeaderSchema.safeParse({
    "x-install-id": parseInstallId(rawInstallId),
  });

  if (!parsed.success) {
    return {
      ok: false as const,
      status: 400,
      body: { error: "Missing x-install-id header" },
    };
  }

  return { ok: true as const, installId: parsed.data["x-install-id"] };
}

function handleServiceError(error: unknown, res: Response) {
  if (!(error instanceof AppStateInputError)) {
    throw error;
  }

  if (error.code === "missing_invite_code") {
    res.status(409).json({ error: error.message });
    return true;
  }

  if (error.code === "invalid_partner_details") {
    res.status(400).json({ error: error.message });
    return true;
  }

  return false;
}

router.get("/state", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const stateService = await stateServicePromise;
  res.json(await stateService.getState(installCheck.installId));
});

router.put("/state/settings", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const bodyCheck = updateSettingsBodySchema.safeParse(req.body ?? {});

  if (!bodyCheck.success) {
    res.status(400).json({ error: "Invalid settings payload" });
    return;
  }

  const stateService = await stateServicePromise;
  res.json(
    await stateService.updateSettings(installCheck.installId, bodyCheck.data),
  );
});

router.put("/state/focus", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const bodyCheck = updateFocusBodySchema.safeParse(req.body ?? {});

  if (!bodyCheck.success) {
    res.status(400).json({ error: "Invalid focus payload" });
    return;
  }

  const stateService = await stateServicePromise;
  res.json(await stateService.updateFocus(installCheck.installId, bodyCheck.data));
});

router.post("/state/stats/reset", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const stateService = await stateServicePromise;
  res.json(await stateService.resetStats(installCheck.installId));
});

router.post("/events/block", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const bodyCheck = recordBlockEventBodySchema.safeParse(req.body ?? {});

  if (!bodyCheck.success) {
    res.status(400).json({ error: "Invalid block event payload" });
    return;
  }

  const stateService = await stateServicePromise;
  res.status(201).json(
    await stateService.recordBlockEvent(installCheck.installId, bodyCheck.data),
  );
});

router.post("/accountability/invite", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const stateService = await stateServicePromise;
  res.status(201).json(await stateService.createInvite(installCheck.installId));
});

router.post("/accountability/link", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const bodyCheck = linkAccountabilityPartnerBodySchema.safeParse(req.body ?? {});

  if (!bodyCheck.success) {
    res.status(400).json({ error: "Invalid accountability partner payload" });
    return;
  }

  try {
    const stateService = await stateServicePromise;
    res.json(
      await stateService.linkAccountabilityPartner(
        installCheck.installId,
        bodyCheck.data,
      ),
    );
  } catch (error) {
    if (!handleServiceError(error, res)) {
      throw error;
    }
  }
});

router.post("/accountability/unlink", async (req, res) => {
  const installCheck = validateHeaders(req.header("x-install-id"));

  if (!installCheck.ok) {
    res.status(installCheck.status).json(installCheck.body);
    return;
  }

  const stateService = await stateServicePromise;
  res.json(await stateService.unlinkAccountabilityPartner(installCheck.installId));
});

export default router;
