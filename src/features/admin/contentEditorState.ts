export type EditorPage = {
  id: string;
  imagePath: string;
  altText: string;
  file?: File;
};

export type EpisodeEditorValues = {
  seriesId: string;
  title: string;
  slug: string;
  episodeNumber: number;
  pages: EditorPage[];
};

export const maxComicImageBytes = 10 * 1024 * 1024;

const allowedComicImageTypes = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export function validateComicImage(file: File) {
  if (!allowedComicImageTypes.has(file.type)) {
    return `${file.name}: รองรับเฉพาะไฟล์ JPG, PNG, WebP, GIF หรือ AVIF`;
  }
  if (file.size > maxComicImageBytes) {
    return `${file.name}: ไฟล์ต้องมีขนาดไม่เกิน 10 MB`;
  }
  return null;
}

export function validateEpisode(values: EpisodeEditorValues) {
  const errors: string[] = [];
  if (!values.seriesId) errors.push('กรุณาเลือกเรื่องการ์ตูน');
  if (!values.title.trim()) errors.push('กรุณาระบุชื่อตอน');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug)) {
    errors.push('Slug ใช้อักษรอังกฤษตัวเล็ก ตัวเลข และขีดกลางเท่านั้น');
  }
  if (!Number.isInteger(values.episodeNumber) || values.episodeNumber < 1) {
    errors.push('ลำดับตอนต้องเป็นจำนวนเต็มตั้งแต่ 1');
  }
  if (!values.pages.length) errors.push('กรุณาเพิ่มภาพอย่างน้อย 1 หน้า');
  return errors;
}

export function reorderPages<T>(pages: readonly T[], from: number, to: number) {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= pages.length ||
    to >= pages.length
  ) {
    return [...pages];
  }

  const next = [...pages];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function createStoragePath(
  seriesId: string,
  episodeId: string,
  kind: 'cover' | 'page',
  fileName: string,
  id: string = crypto.randomUUID(),
) {
  const extension = fileName
    .split('.')
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const suffix = extension ? `.${extension}` : '';
  return `series/${seriesId}/episodes/${episodeId}/${kind}-${id}${suffix}`;
}
