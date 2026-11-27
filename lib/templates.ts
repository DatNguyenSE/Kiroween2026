import manifestJson from "@/templates/manifest.json";

/** The only reader of templates/manifest.json (Requirement 24.1). */
export interface TemplateClip {
  label: string;
  /** Repository path of the file, used by scripts. */
  file: string;
  /** Public URL served by Next.js from /public. */
  src: string;
  durationMs: number;
  hasAudio: boolean;
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  shortTermMaxLufs: number | null;
  momentaryMaxLufs: number | null;
}

export interface TemplateEntry {
  id: string;
  label: string;
  license: string;
  greeting: TemplateClip;
  scare: TemplateClip;
}

export interface TemplateManifest {
  version: number;
  templates: TemplateEntry[];
}

export const manifest = manifestJson as TemplateManifest;

export const DEFAULT_TEMPLATE_ID = manifest.templates[0].id;

export function getTemplate(id: string): TemplateEntry | undefined {
  return manifest.templates.find((t) => t.id === id);
}
