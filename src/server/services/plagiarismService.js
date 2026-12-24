import crypto from 'node:crypto';
import fs from 'node:fs';
import { EXTERNAL_PLAGIARISM_PROVIDERS } from '../../utils/domainRules.js';

export class PlagiarismServiceConfigError extends Error {
  statusCode = 503;
  constructor(message) {
    super(message);
    this.name = 'PlagiarismServiceConfigError';
  }
}

export function isExternalScanConfigured() {
  return Boolean(process.env.PLAGIARISM_API_URL?.trim());
}

export function getSupportedExternalProviders() {
  return EXTERNAL_PLAGIARISM_PROVIDERS;
}

/**
 * Calls the configured external originality checking service (PLAGIARISM_API_URL)
 * for an uploaded project document. Never fabricates synthetic scan scores locally.
 */
export async function runExternalPlagiarismScan(params) {
  const apiUrl = process.env.PLAGIARISM_API_URL?.trim();
  if (!apiUrl) {
    throw new PlagiarismServiceConfigError(
      'Automated external plagiarism scanning requires PLAGIARISM_API_URL to be configured in the server environment. You may still record verified report references obtained from Turnitin, iThenticate, Copyleaks, Ouriginal, or CrossRef.'
    );
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(apiUrl);
  } catch {
    throw new PlagiarismServiceConfigError('Invalid PLAGIARISM_API_URL configuration.');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new PlagiarismServiceConfigError('PLAGIARISM_API_URL must use http or https.');
  }

  let checksumSha256 = null;
  let contentBase64 = null;
  if (params.filePath && fs.existsSync(params.filePath)) {
    const buf = fs.readFileSync(params.filePath);
    checksumSha256 = crypto.createHash('sha256').update(buf).digest('hex');
    contentBase64 = buf.toString('base64');
  }

  const headers = {
    'Content-Type': 'application/json',
  };
  const apiKey = process.env.PLAGIARISM_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(parsedUrl.toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      projectCode: params.projectCode,
      documentLabel: params.documentLabel,
      providerName: params.providerName,
      checksumSha256,
      contentBase64,
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw new Error(
      `External plagiarism service returned HTTP ${response.status}${bodyText ? `: ${bodyText.slice(0, 160)}` : ''}`
    );
  }

  const data = (await response.json());

  const similarity = Number(data.similarityPercent);
  const reportReference =
    typeof data.reportReference === 'string' && data.reportReference.trim()
      ? data.reportReference.trim()
      : '';

  if (!Number.isFinite(similarity) || similarity < 0 || similarity > 100 || !reportReference) {
    throw new Error('External plagiarism service returned an incomplete payload.');
  }

  return {
    similarityPercent: Number(similarity.toFixed(1)),
    reportReference,
    providerName:
      typeof data.providerName === 'string' && data.providerName.trim()
        ? data.providerName.trim()
        : params.providerName,
    notes: typeof data.notes === 'string' ? data.notes.trim() : undefined,
  };
}
