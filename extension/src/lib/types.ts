import { z } from 'zod';

export const CATEGORIES = [
  'data_collection',
  'third_party_sharing',
  'data_sale',
  'tracking',
  'retention',
  'user_rights',
  'security',
  'biometric',
  'children',
  'arbitration',
  'unilateral_changes',
  'other',
] as const;

export const categorySchema = z.enum(CATEGORIES);
export const severitySchema = z.enum(['high', 'medium', 'low']);

export const findingSchema = z.object({
  category: categorySchema,
  quote: z.string().min(1),
  offset: z.number().int().nonnegative(),
  severity: severitySchema,
});

export const analyzeResponseSchema = z.object({
  url: z.string(),
  analyzed_at: z.string(),
  cached: z.boolean(),
  risk_score: z.number().int().min(0).max(100),
  findings: z.array(findingSchema),
});

export const errorResponseSchema = z.object({
  error: z.string(),
  detail: z.string().optional().default(''),
});

export const analyzeRequestSchema = z.object({
  url: z.string(),
  title: z.string(),
  text: z.string().min(1),
});

export const rawLinkSchema = z.object({
  href: z.string(),
  text: z.string(),
  rel: z.string(),
});

export const policyCandidateSchema = rawLinkSchema.extend({
  score: z.number().int(),
  reasons: z.array(z.string()),
});

export type RawLink = z.infer<typeof rawLinkSchema>;
export type PolicyCandidate = z.infer<typeof policyCandidateSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Severity = z.infer<typeof severitySchema>;
export type Finding = z.infer<typeof findingSchema>;
export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;
export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;
