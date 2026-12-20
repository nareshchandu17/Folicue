import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ChatRequestSchema,
  GuestScanRequestSchema,
  ImageAnalysisRequestSchema,
  MediaValidationError,
  SpeechRequestSchema,
  TitleRequestSchema,
  TranscribeRequestSchema,
  validateAndSanitizeImage,
  validateAudioPayload,
} from '../src/server/aiValidation';
import {
  AI_FEATURE_LIMITS,
  AiQuotaExceededError,
  clearServerScanQuotas,
  consumeAiFeatureQuota,
} from '../src/server/scanQuotaService';

describe('AI Endpoint Validation, Media Sanitization & Feature Quotas', () => {
  beforeEach(() => {
    clearServerScanQuotas();
  });

  it('validates per-endpoint Zod schemas and rejects oversized or unknown fields', () => {
    // Speech: valid vs too long vs extra field
    expect(SpeechRequestSchema.safeParse({ text: 'Water your monstera weekly.' }).success).toBe(true);
    expect(SpeechRequestSchema.safeParse({ text: 'x'.repeat(1501) }).success).toBe(false);
    expect(SpeechRequestSchema.safeParse({ text: 'hi', extra: 1 }).success).toBe(false);

    // Chat: matches frontend { role, parts: [{ text }] } payload and caps history at 20
    const validChat = ChatRequestSchema.safeParse({
      message: 'Why are my leaves yellowing?',
      history: [{ role: 'user', parts: [{ text: 'Hello' }] }],
      gardenContext: 'Monstera Deliciosa',
      isVoiceActive: false,
    });
    expect(validChat.success).toBe(true);

    const tooManyTurns = Array.from({ length: 21 }, () => ({
      role: 'user' as const,
      parts: [{ text: 'turn' }],
    }));
    expect(
      ChatRequestSchema.safeParse({
        message: 'hi',
        history: tooManyTurns,
      }).success
    ).toBe(false);

    // Title & ImageAnalysis & GuestScan
    expect(TitleRequestSchema.safeParse({ message: '' }).success).toBe(false);
    expect(TitleRequestSchema.safeParse({ message: 'Yellow leaf help' }).success).toBe(true);
    expect(ImageAnalysisRequestSchema.safeParse({ image: '' }).success).toBe(false);
    expect(GuestScanRequestSchema.safeParse({ image: 'abc', contextNotes: 'x'.repeat(501) }).success).toBe(false);
    expect(TranscribeRequestSchema.safeParse({ audio: '' }).success).toBe(false);
  });

  it('validates image magic bytes and re-encodes valid PNG/JPEG images via sharp', async () => {
    const pngBuf = await sharp({
      create: {
        width: 64,
        height: 48,
        channels: 3,
        background: { r: 44, g: 71, b: 24 },
      },
    })
      .png()
      .toBuffer();

    const dataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;
    const sanitized = await validateAndSanitizeImage(dataUrl);

    expect(sanitized.mimeType).toBe('image/jpeg');
    expect(sanitized.width).toBe(64);
    expect(sanitized.height).toBe(48);
    expect(sanitized.byteLength).toBeGreaterThan(0);

    // Verify re-encoded output starts with JPEG magic bytes FF D8 FF
    const outBuf = Buffer.from(sanitized.base64, 'base64');
    expect(outBuf[0]).toBe(0xff);
    expect(outBuf[1]).toBe(0xd8);
    expect(outBuf[2]).toBe(0xff);
  });

  it('rejects non-image payloads, SVG, and malformed Base64', async () => {
    // Plain text ("test")
    await expect(validateAndSanitizeImage('dGVzdA==')).rejects.toThrow(MediaValidationError);

    // SVG masquerading as image
    const svgBase64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
    await expect(validateAndSanitizeImage(`data:image/svg+xml;base64,${svgBase64}`)).rejects.toThrow(
      MediaValidationError
    );

    // Invalid Base64 characters
    await expect(validateAndSanitizeImage('!!!not-base64!!!')).rejects.toThrow(MediaValidationError);
  });

  it('enforces audio MIME allowlist and decoded byte-size bounds', () => {
    const validAudio = Buffer.alloc(64, 0x1a).toString('base64');
    const ok = validateAudioPayload(validAudio, 'audio/webm;codecs=opus');
    expect(ok.mimeType).toBe('audio/webm');
    expect(ok.byteLength).toBe(64);

    // Disallowed MIME type
    expect(() => validateAudioPayload(validAudio, 'application/javascript')).toThrow(
      MediaValidationError
    );

    // Too short (< 16 bytes)
    const tinyAudio = Buffer.from('tiny').toString('base64');
    expect(() => validateAudioPayload(tinyAudio, 'audio/webm')).toThrow(MediaValidationError);
  });

  it('charges monthly AI quotas for speech, transcribe, title, and chat', async () => {
    const uid = 'uid_ai_quota_test';
    const speechLimit = AI_FEATURE_LIMITS.speech.free;

    for (let i = 0; i < speechLimit; i += 1) {
      const res = await consumeAiFeatureQuota(uid, 'speech');
      expect(res.used).toBe(i + 1);
    }

    await expect(consumeAiFeatureQuota(uid, 'speech')).rejects.toThrow(AiQuotaExceededError);

    // Separate feature counter (chat) still has its own quota
    const chatRes = await consumeAiFeatureQuota(uid, 'chat');
    expect(chatRes.used).toBe(1);
    expect(chatRes.limit).toBe(AI_FEATURE_LIMITS.chat.free);
  });
});
