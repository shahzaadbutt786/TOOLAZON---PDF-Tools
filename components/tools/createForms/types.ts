export type FieldType =
  | 'text'
  | 'textarea'
  | 'checkbox'
  | 'radio'
  | 'dropdown'
  | 'date'
  | 'number'
  | 'email'
  | 'signature'
  | 'initials'
  | 'image'
  | 'submit'
  | 'label';

export type WorkspaceMode = 'scratch' | 'upload' | 'preview';

export type PagePresetKey = 'a4' | 'letter' | 'legal';

export interface PagePreset {
  key: PagePresetKey;
  label: string;
  width: number;
  height: number;
}

export const PAGE_PRESETS: Record<PagePresetKey, PagePreset> = {
  a4: { key: 'a4', label: 'A4 (595 × 842 pt)', width: 595, height: 842 },
  letter: { key: 'letter', label: 'US Letter (612 × 792 pt)', width: 612, height: 792 },
  legal: { key: 'legal', label: 'US Legal (612 × 1008 pt)', width: 612, height: 1008 },
};

export const FONT_FAMILIES = ['Helvetica', 'Times Roman', 'Courier'] as const;
export type FontFamilyOption = (typeof FONT_FAMILIES)[number];

export interface FormPage {
  id: string;
  width: number;
  height: number;
  sourceType: 'blank' | 'pdf';
  sourcePageIndex?: number; // 0-based index in uploadedPdfBytes
  previewDataUrl?: string;
}

export interface FormField {
  id: string;
  pageId: string;
  type: FieldType;
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
  label: string;
  showLabel: boolean;
  placeholder?: string;
  defaultValue?: string;
  defaultChecked?: boolean;
  options?: string[];
  value?: string; // export value for radio options
  required?: boolean;
  readOnly?: boolean;
  fontSize: number;
  fontFamily: FontFamilyOption;
  color: string; // text color hex
  bgColor: string;
  transparentBg: boolean;
  borderColor: string;
  borderWidth: number;
  imageDataUrl?: string;
  imageFileName?: string;
  imageFit?: 'contain' | 'cover';
}

export interface PreviewSignatureValue {
  dataUrl: string;
  label: string;
}

export interface PreviewValuesMap {
  [fieldIdOrGroup: string]: string | boolean | PreviewSignatureValue | undefined;
}

export interface HistorySnapshot {
  pages: FormPage[];
  fields: FormField[];
}

export interface FormProjectJson {
  version: 2;
  app: 'Toolazon Create PDF Form';
  createdAt: string;
  documentTitle: string;
  pagePreset: PagePresetKey;
  pages: Array<{
    id: string;
    width: number;
    height: number;
    sourceType: 'blank' | 'pdf';
    sourcePageIndex?: number;
  }>;
  fields: FormField[];
}

export interface PaletteElementSpec {
  type: FieldType;
  label: string;
  shortDesc: string;
  category: 'input' | 'choice' | 'signature' | 'media' | 'action';
}

export const PALETTE_ELEMENTS: PaletteElementSpec[] = [
  { type: 'text', label: 'Text Field', shortDesc: 'Single-line text input', category: 'input' },
  { type: 'textarea', label: 'Multiline Text', shortDesc: 'Paragraph & notes box', category: 'input' },
  { type: 'checkbox', label: 'Checkbox', shortDesc: 'Toggle yes / no option', category: 'choice' },
  { type: 'radio', label: 'Radio Button', shortDesc: 'Single choice in a group', category: 'choice' },
  { type: 'dropdown', label: 'Dropdown', shortDesc: 'Select list of choices', category: 'choice' },
  { type: 'date', label: 'Date Field', shortDesc: 'Formatted date entry', category: 'input' },
  { type: 'number', label: 'Number Field', shortDesc: 'Numeric value input', category: 'input' },
  { type: 'email', label: 'Email Field', shortDesc: 'Email address input', category: 'input' },
  { type: 'signature', label: 'Signature Field', shortDesc: 'Visual handwritten signature', category: 'signature' },
  { type: 'initials', label: 'Initials Field', shortDesc: 'Visual signer initials box', category: 'signature' },
  { type: 'image', label: 'Image Box', shortDesc: 'Add or upload an image', category: 'media' },
  { type: 'submit', label: 'Submit Button', shortDesc: 'Interactive action button', category: 'action' },
];

export const createUid = (prefix = 'id'): string => {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
};

export const sanitizeFieldName = (raw: string): string => {
  const cleaned = raw.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_.-]/g, '');
  return cleaned || 'field';
};

export const generateNextFieldName = (type: FieldType, existingFields: FormField[]): string => {
  const baseMap: Record<FieldType, string> = {
    text: 'text_field',
    textarea: 'multiline_text',
    checkbox: 'checkbox',
    radio: 'radio_group',
    dropdown: 'dropdown',
    date: 'date_field',
    number: 'number_field',
    email: 'email_address',
    signature: 'signature',
    initials: 'initials',
    image: 'image_box',
    submit: 'submit_button',
    label: 'static_label',
  };
  const base = baseMap[type] || 'field';
  const existingNames = new Set(existingFields.map((f) => f.name.toLowerCase()));
  let idx = 1;
  while (existingNames.has(`${base}_${idx}`.toLowerCase())) {
    idx += 1;
  }
  return `${base}_${idx}`;
};

export const createDefaultField = (
  type: FieldType,
  page: FormPage,
  existingFields: FormField[],
  coords?: { x: number; y: number },
  snapStep = 1
): FormField => {
  const onPageCount = existingFields.filter((f) => f.pageId === page.id).length;

  const defaults: Record<
    FieldType,
    {
      width: number;
      height: number;
      label: string;
      showLabel: boolean;
      placeholder?: string;
      bgColor: string;
      transparentBg: boolean;
      borderColor: string;
      borderWidth: number;
      color: string;
    }
  > = {
    text: {
      width: 190,
      height: 28,
      label: 'Full Name',
      showLabel: false,
      placeholder: 'Enter text...',
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#94a3b8',
      borderWidth: 1,
      color: '#0f172a',
    },
    textarea: {
      width: 240,
      height: 84,
      label: 'Comments',
      showLabel: false,
      placeholder: 'Enter details...',
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#94a3b8',
      borderWidth: 1,
      color: '#0f172a',
    },
    checkbox: {
      width: 20,
      height: 20,
      label: 'I agree',
      showLabel: false,
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#64748b',
      borderWidth: 1,
      color: '#0f172a',
    },
    radio: {
      width: 20,
      height: 20,
      label: 'Option 1',
      showLabel: false,
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#64748b',
      borderWidth: 1,
      color: '#0f172a',
    },
    dropdown: {
      width: 190,
      height: 28,
      label: 'Select Option',
      showLabel: false,
      placeholder: 'Choose...',
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#94a3b8',
      borderWidth: 1,
      color: '#0f172a',
    },
    date: {
      width: 150,
      height: 28,
      label: 'Date',
      showLabel: false,
      placeholder: 'YYYY-MM-DD',
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#94a3b8',
      borderWidth: 1,
      color: '#0f172a',
    },
    number: {
      width: 150,
      height: 28,
      label: 'Amount',
      showLabel: false,
      placeholder: '0.00',
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#94a3b8',
      borderWidth: 1,
      color: '#0f172a',
    },
    email: {
      width: 210,
      height: 28,
      label: 'Email Address',
      showLabel: false,
      placeholder: 'name@example.com',
      bgColor: '#ffffff',
      transparentBg: false,
      borderColor: '#94a3b8',
      borderWidth: 1,
      color: '#0f172a',
    },
    signature: {
      width: 210,
      height: 58,
      label: 'Signature',
      showLabel: false,
      placeholder: 'Visual Signature',
      bgColor: '#f8fafc',
      transparentBg: false,
      borderColor: '#4f46e5',
      borderWidth: 1,
      color: '#1e293b',
    },
    initials: {
      width: 100,
      height: 46,
      label: 'Initials',
      showLabel: false,
      placeholder: 'Initials',
      bgColor: '#f8fafc',
      transparentBg: false,
      borderColor: '#4f46e5',
      borderWidth: 1,
      color: '#1e293b',
    },
    image: {
      width: 160,
      height: 110,
      label: 'Image',
      showLabel: false,
      placeholder: 'Click to Upload Image',
      bgColor: '#f8fafc',
      transparentBg: false,
      borderColor: '#94a3b8',
      borderWidth: 1,
      color: '#475569',
    },
    submit: {
      width: 150,
      height: 36,
      label: 'Submit Form',
      showLabel: false,
      bgColor: '#4f46e5',
      transparentBg: false,
      borderColor: '#4338ca',
      borderWidth: 1,
      color: '#ffffff',
    },
    label: {
      width: 200,
      height: 24,
      label: 'Section Heading',
      showLabel: false,
      bgColor: '#ffffff',
      transparentBg: true,
      borderColor: '#94a3b8',
      borderWidth: 0,
      color: '#0f172a',
    },
  };

  const d = defaults[type];
  const fallbackX = Math.min(page.width - d.width - 10, 48 + ((onPageCount * 16) % 180));
  const fallbackY = Math.min(page.height - d.height - 10, 56 + ((onPageCount * 36) % Math.max(120, page.height - 160)));

  const rawX = coords ? coords.x - d.width / 2 : fallbackX;
  const rawY = coords ? coords.y - d.height / 2 : fallbackY;

  const step = Math.max(1, snapStep);
  const snappedX = step > 1 ? Math.round(rawX / step) * step : Math.round(rawX);
  const snappedY = step > 1 ? Math.round(rawY / step) * step : Math.round(rawY);

  const clampedX = Math.max(0, Math.min(snappedX, Math.max(0, page.width - d.width)));
  const clampedY = Math.max(0, Math.min(snappedY, Math.max(0, page.height - d.height)));

  return {
    id: createUid('fld'),
    pageId: page.id,
    type,
    x: clampedX,
    y: clampedY,
    width: d.width,
    height: d.height,
    name: generateNextFieldName(type, existingFields),
    label: d.label,
    showLabel: d.showLabel,
    placeholder: d.placeholder,
    defaultValue: '',
    defaultChecked: false,
    options: type === 'dropdown' ? ['Option 1', 'Option 2', 'Option 3'] : undefined,
    value: type === 'radio' ? 'option_1' : undefined,
    required: false,
    readOnly: false,
    fontSize: type === 'submit' ? 12 : 11,
    fontFamily: 'Helvetica',
    color: d.color,
    bgColor: d.bgColor,
    transparentBg: d.transparentBg,
    borderColor: d.borderColor,
    borderWidth: d.borderWidth,
    imageFit: type === 'image' ? 'contain' : undefined,
  };
};
