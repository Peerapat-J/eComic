import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { EpisodePageRow, SeriesRow } from '../../lib/content/types';
import {
  createAdminContentRepository,
  type AdminContentRepository,
  type EditableEpisode,
  type SeriesCreateInput,
} from './AdminContentRepository';
import {
  reorderPages,
  validateComicImage,
  validateEpisode,
  type EditorPage,
} from './contentEditorState';

type Editor = {
  id?: string;
  seriesId: string;
  title: string;
  slug: string;
  description: string;
  episodeNumber: number;
  displayOrder: number;
  status: 'draft' | 'published';
  coverFile?: File;
  coverPreviewUrl?: string;
  coverPath: string | null;
  pages: EditorPage[];
};

const blankEditor = (seriesId = ''): Editor => ({
  seriesId,
  title: '',
  slug: '',
  description: '',
  episodeNumber: 1,
  displayOrder: 0,
  status: 'draft',
  coverPath: null,
  pages: [],
});

const blankSeries = (): SeriesCreateInput => ({
  title: '',
  slug: '',
  description: null,
});

const isSlug = (value: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

function fromEpisode(
  episode: EditableEpisode,
  pages: EpisodePageRow[],
): Editor {
  return {
    id: episode.id,
    seriesId: episode.series_id,
    title: episode.title,
    slug: episode.slug,
    description: episode.description ?? '',
    episodeNumber: episode.episode_number,
    displayOrder: episode.display_order,
    status: episode.status,
    coverPath: episode.cover_image_path,
    pages: pages.map((page) => ({
      id: page.id,
      imagePath: page.image_path,
      altText: page.alt_text ?? '',
    })),
  };
}

export function ContentManagerPage({
  repository,
}: {
  repository?: AdminContentRepository;
}) {
  const storedRepository = useRef<AdminContentRepository | null>(null);
  const contentRepository =
    repository ?? (storedRepository.current ??= createAdminContentRepository());
  const [series, setSeries] = useState<SeriesRow[]>([]);
  const [episodes, setEpisodes] = useState<EditableEpisode[]>([]);
  const [editor, setEditor] = useState<Editor>(blankEditor());
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [preview, setPreview] = useState(false);
  const [draggedPage, setDraggedPage] = useState<number | null>(null);
  const [showSeriesForm, setShowSeriesForm] = useState(false);
  const [newSeries, setNewSeries] = useState<SeriesCreateInput>(blankSeries);
  const [seriesBusy, setSeriesBusy] = useState(false);

  const selectedSeries = series.find((item) => item.id === editor.seriesId);

  const loadEpisodes = useCallback(
    async (seriesId: string) => {
      if (!seriesId) return setEpisodes([]);
      setEpisodes(await contentRepository.listEpisodes(seriesId));
    },
    [contentRepository],
  );

  useEffect(() => {
    let cancelled = false;
    void contentRepository
      .listSeries()
      .then(async (nextSeries) => {
        if (cancelled) return;
        setSeries(nextSeries);
        setShowSeriesForm(nextSeries.length === 0);
        const selectedSeriesId = nextSeries[0]?.id ?? '';
        setEditor((current) =>
          current.seriesId ? current : blankEditor(selectedSeriesId),
        );
        await loadEpisodes(selectedSeriesId);
      })
      .catch(() => !cancelled && setMessage('ไม่สามารถโหลดข้อมูลผู้ดูแลได้'));
    return () => {
      cancelled = true;
    };
  }, [contentRepository, loadEpisodes]);

  const update = <Key extends keyof Editor>(key: Key, value: Editor[Key]) => {
    setEditor((current) => ({ ...current, [key]: value }));
  };

  const chooseEpisode = async (episode: EditableEpisode) => {
    const pages = await contentRepository.listPages(episode.id);
    setEditor(fromEpisode(episode, pages));
    setErrors([]);
    setMessage('');
  };

  const addPages = (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files);
    const validationErrors = selected
      .map(validateComicImage)
      .filter((error): error is string => Boolean(error));
    const additions = selected
      .filter((file) => !validateComicImage(file))
      .map((file) => ({
        id: crypto.randomUUID(),
        imagePath: URL.createObjectURL(file),
        altText: '',
        file,
      }));
    setErrors(validationErrors);
    setEditor((current) => ({
      ...current,
      pages: [...current.pages, ...additions],
    }));
  };

  const createSeries = async () => {
    if (!newSeries.title.trim() || !isSlug(newSeries.slug)) {
      setMessage('ระบุชื่อเรื่องและ slug ภาษาอังกฤษตัวเล็กให้ถูกต้อง');
      return;
    }
    try {
      const saved = await contentRepository.createSeries(newSeries);
      setSeries((current) => [...current, saved]);
      setEditor(blankEditor(saved.id));
      setEpisodes([]);
      setNewSeries(blankSeries());
      setShowSeriesForm(false);
      setMessage('สร้างเรื่องการ์ตูนแล้ว สามารถเพิ่มตอนใหม่ได้');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'สร้างเรื่องไม่สำเร็จ',
      );
    }
  };

  const toggleSeriesStatus = async () => {
    if (!selectedSeries || seriesBusy) return;
    const nextStatus =
      selectedSeries.status === 'published' ? 'draft' : 'published';
    setSeriesBusy(true);
    setMessage(
      nextStatus === 'published'
        ? 'กำลังเผยแพร่เรื่องการ์ตูน…'
        : 'กำลังย้ายเรื่องกลับเป็น draft…',
    );
    try {
      const saved = await contentRepository.setSeriesStatus(
        selectedSeries.id,
        nextStatus,
      );
      setSeries((current) =>
        current.map((item) => (item.id === saved.id ? saved : item)),
      );
      setMessage(
        nextStatus === 'published'
          ? 'เผยแพร่เรื่องแล้ว ตอนที่เผยแพร่จะปรากฏในหน้า public'
          : 'ย้ายเรื่องกลับเป็น draft แล้ว เนื้อหาจะถูกซ่อนจากหน้า public',
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'เปลี่ยนสถานะเรื่องไม่สำเร็จ',
      );
    } finally {
      setSeriesBusy(false);
    }
  };

  const save = async () => {
    const nextErrors = validateEpisode({
      seriesId: editor.seriesId,
      title: editor.title,
      slug: editor.slug,
      episodeNumber: editor.episodeNumber,
      pages: editor.pages,
    });
    if (nextErrors.length) return setErrors(nextErrors);
    setErrors([]);
    setProgress(0);
    setMessage('กำลังบันทึก…');
    try {
      const saved = await contentRepository.saveEpisode(
        {
          id: editor.id,
          series_id: editor.seriesId,
          title: editor.title,
          slug: editor.slug,
          description: editor.description,
          episode_number: editor.episodeNumber,
          display_order: editor.displayOrder,
          status: editor.status,
          cover_image_path: editor.coverPath,
          coverFile: editor.coverFile,
          pages: editor.pages,
        },
        setProgress,
      );
      await loadEpisodes(saved.series_id);
      const pages = await contentRepository.listPages(saved.id);
      setEditor(fromEpisode(saved, pages));
      setMessage(
        editor.status === 'published' ? 'เผยแพร่ตอนแล้ว' : 'บันทึก draft แล้ว',
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setProgress(null);
    }
  };

  const removePage = (index: number) =>
    setEditor((current) => ({
      ...current,
      pages: current.pages.filter((_, pageIndex) => pageIndex !== index),
    }));

  const replacePage = (index: number, file: File | undefined) => {
    if (!file) return;
    const error = validateComicImage(file);
    if (error) {
      setErrors([error]);
      return;
    }
    setErrors([]);
    setEditor((current) => ({
      ...current,
      pages: current.pages.map((page, pageIndex) =>
        pageIndex === index
          ? { ...page, file, imagePath: URL.createObjectURL(file) }
          : page,
      ),
    }));
  };

  const deleteEpisode = async () => {
    const selected = episodes.find((episode) => episode.id === editor.id);
    if (
      !selected ||
      !window.confirm(`ลบ “${selected.title}” และภาพทั้งหมดหรือไม่?`)
    )
      return;
    try {
      await contentRepository.deleteEpisode(selected);
      await loadEpisodes(selected.series_id);
      setEditor(blankEditor(selected.series_id));
      setMessage('ลบตอนและไฟล์ที่เกี่ยวข้องแล้ว');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ลบตอนไม่สำเร็จ');
    }
  };

  return (
    <main className="content-manager app-shell">
      <header className="content-manager__header app-page-header">
        <div>
          <p className="admin-eyebrow app-eyebrow">Content Admin</p>
          <h1>จัดการตอนการ์ตูน</h1>
          <p>บันทึก draft, ตรวจตัวอย่าง และเผยแพร่เมื่อพร้อม</p>
        </div>
        <Link className="secondary-button app-button" to="/admin">
          กลับศูนย์ควบคุม
        </Link>
      </header>

      <div className="content-manager__layout">
        <aside className="episode-library app-panel">
          <label>
            เรื่องการ์ตูน
            <select
              className="app-control"
              disabled={series.length === 0}
              value={editor.seriesId}
              onChange={(event) => {
                const seriesId = event.target.value;
                setEditor(blankEditor(seriesId));
                void loadEpisodes(seriesId);
              }}
            >
              {!series.length && (
                <option value="">ยังไม่มีเรื่องการ์ตูน</option>
              )}
              {series.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          {selectedSeries && (
            <section className="series-status" aria-label="สถานะเรื่องการ์ตูน">
              <div>
                <span>สถานะเรื่อง</span>
                <strong>
                  {selectedSeries.status === 'published'
                    ? 'เผยแพร่แล้ว'
                    : 'Draft'}
                </strong>
              </div>
              <button
                className={
                  selectedSeries.status === 'published'
                    ? 'secondary-button app-button'
                    : 'primary-button app-button app-button--primary'
                }
                disabled={seriesBusy}
                onClick={() => void toggleSeriesStatus()}
                type="button"
              >
                {seriesBusy
                  ? 'กำลังบันทึก…'
                  : selectedSeries.status === 'published'
                    ? 'ย้ายเรื่องกลับ Draft'
                    : 'เผยแพร่เรื่อง'}
              </button>
            </section>
          )}
          {showSeriesForm ? (
            <section
              aria-label="สร้างเรื่องการ์ตูนใหม่"
              className="series-editor"
            >
              <label>
                ชื่อเรื่อง
                <input
                  value={newSeries.title}
                  onChange={(event) =>
                    setNewSeries((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                Slug เรื่อง
                <input
                  placeholder="energy-school-mission"
                  value={newSeries.slug}
                  onChange={(event) =>
                    setNewSeries((current) => ({
                      ...current,
                      slug: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                คำอธิบาย
                <textarea
                  rows={2}
                  value={newSeries.description ?? ''}
                  onChange={(event) =>
                    setNewSeries((current) => ({
                      ...current,
                      description: event.target.value || null,
                    }))
                  }
                />
              </label>
              <button
                className="primary-button app-button app-button--primary"
                onClick={() => void createSeries()}
                type="button"
              >
                สร้างเรื่องการ์ตูน
              </button>
            </section>
          ) : (
            <button
              className="secondary-button app-button"
              onClick={() => setShowSeriesForm(true)}
              type="button"
            >
              + สร้างเรื่องการ์ตูน
            </button>
          )}
          <button
            className="primary-button app-button app-button--primary"
            disabled={!editor.seriesId}
            onClick={() => {
              setEditor(blankEditor(editor.seriesId));
              setErrors([]);
            }}
            type="button"
          >
            + เพิ่มตอนใหม่
          </button>
          <div className="episode-library__items">
            {episodes.map((episode) => (
              <button
                className={episode.id === editor.id ? 'is-selected' : ''}
                key={episode.id}
                onClick={() => void chooseEpisode(episode)}
                type="button"
              >
                <span>
                  EP. {String(episode.episode_number).padStart(2, '0')}
                </span>
                <strong>{episode.title}</strong>
                <small>
                  {episode.status === 'published' ? 'เผยแพร่' : 'draft'}
                </small>
              </button>
            ))}
          </div>
        </aside>

        <section
          className="episode-editor app-panel"
          aria-label="ตัวแก้ไขตอนการ์ตูน"
        >
          <div className="episode-editor__actions">
            <span>{editor.id ? 'กำลังแก้ไขตอน' : 'ตอนใหม่'}</span>
            <button
              className="secondary-button app-button"
              onClick={() => setPreview((value) => !value)}
              type="button"
            >
              {preview ? 'ปิดตัวอย่าง' : 'ดูตัวอย่าง'}
            </button>
            {editor.id && (
              <button
                className="danger-button app-button app-button--danger"
                onClick={() => void deleteEpisode()}
                type="button"
              >
                ลบตอน
              </button>
            )}
          </div>
          {errors.length > 0 && (
            <ul className="editor-errors" role="alert">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
          {message && (
            <p aria-live="polite" className="editor-message">
              {message}
            </p>
          )}
          {progress !== null && (
            <progress
              aria-label="ความคืบหน้าการอัปโหลด"
              max="100"
              value={progress}
            >
              {progress}%
            </progress>
          )}
          <div className="editor-fields">
            <label>
              ชื่อตอน
              <input
                className="app-control"
                value={editor.title}
                onChange={(event) => update('title', event.target.value)}
              />
            </label>
            <label>
              Slug
              <input
                className="app-control"
                value={editor.slug}
                onChange={(event) => update('slug', event.target.value)}
              />
            </label>
            <label>
              ลำดับตอน
              <input
                className="app-control"
                min="1"
                type="number"
                value={editor.episodeNumber}
                onChange={(event) =>
                  update('episodeNumber', Number(event.target.value))
                }
              />
            </label>
            <label>
              ลำดับแสดง
              <input
                className="app-control"
                min="0"
                type="number"
                value={editor.displayOrder}
                onChange={(event) =>
                  update('displayOrder', Number(event.target.value))
                }
              />
            </label>
            <label>
              สถานะ
              <select
                className="app-control"
                value={editor.status}
                onChange={(event) =>
                  update('status', event.target.value as Editor['status'])
                }
              >
                <option value="draft">Draft</option>
                <option value="published">เผยแพร่</option>
              </select>
            </label>
            <label>
              คำอธิบาย
              <textarea
                className="app-control"
                rows={3}
                value={editor.description}
                onChange={(event) => update('description', event.target.value)}
              />
            </label>
          </div>
          <label className="upload-field">
            ภาพปก
            <input
              accept=".jpg,.jpeg,.png,.webp,.gif,.avif"
              type="file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                const error = file ? validateComicImage(file) : null;
                setErrors(error ? [error] : []);
                if (!error) {
                  setEditor((current) => ({
                    ...current,
                    coverFile: file,
                    coverPreviewUrl: file
                      ? URL.createObjectURL(file)
                      : undefined,
                  }));
                }
              }}
            />
            {editor.coverFile?.name ?? editor.coverPath ?? 'ยังไม่มีภาพปก'}
          </label>
          <div className="page-editor__header">
            <h2>หน้าการ์ตูน</h2>
            <label className="primary-button app-button app-button--primary">
              เพิ่มภาพ
              <input
                accept=".jpg,.jpeg,.png,.webp,.gif,.avif"
                hidden
                multiple
                type="file"
                onChange={(event) => addPages(event.target.files)}
              />
            </label>
          </div>
          <ol className="page-editor">
            {editor.pages.map((page, index) => (
              <li
                draggable
                key={page.id}
                onDragOver={(event) => event.preventDefault()}
                onDragStart={() => setDraggedPage(index)}
                onDrop={() => {
                  if (draggedPage !== null)
                    update(
                      'pages',
                      reorderPages(editor.pages, draggedPage, index),
                    );
                  setDraggedPage(null);
                }}
              >
                <span
                  aria-label={`หน้าที่ ${index + 1}`}
                  className="page-editor__number"
                >
                  {index + 1}
                </span>
                <span className="page-editor__name">
                  {page.file?.name ?? page.imagePath}
                </span>
                <input
                  aria-label={`คำอธิบายหน้า ${index + 1}`}
                  placeholder="คำอธิบายภาพ"
                  value={page.altText}
                  onChange={(event) =>
                    update(
                      'pages',
                      editor.pages.map((item, pageIndex) =>
                        pageIndex === index
                          ? { ...item, altText: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
                <label className="page-editor__replace">
                  แทนที่
                  <input
                    accept=".jpg,.jpeg,.png,.webp,.gif,.avif"
                    aria-label={`แทนที่ภาพหน้า ${index + 1}`}
                    hidden
                    type="file"
                    onChange={(event) =>
                      replacePage(index, event.target.files?.[0])
                    }
                  />
                </label>
                <button onClick={() => removePage(index)} type="button">
                  ลบ
                </button>
              </li>
            ))}
          </ol>
          {preview && (
            <section className="episode-preview">
              <h2>ตัวอย่างก่อนเผยแพร่</h2>
              <p>{editor.title || 'ยังไม่ได้ระบุชื่อตอน'}</p>
              <p>
                {editor.pages.length} หน้า ·{' '}
                {editor.status === 'published' ? 'พร้อมเผยแพร่' : 'draft'}
              </p>
              <div className="episode-preview__pages">
                {editor.coverPath || editor.coverFile ? (
                  <figure>
                    <img
                      alt="ตัวอย่างภาพปก"
                      src={contentRepository.resolveImageUrl(
                        editor.coverPreviewUrl ?? editor.coverPath ?? '',
                      )}
                    />
                    <figcaption>ภาพปก</figcaption>
                  </figure>
                ) : null}
                {editor.pages.map((page, index) => (
                  <figure key={page.id}>
                    <img
                      alt={`ตัวอย่างหน้าที่ ${index + 1}`}
                      src={contentRepository.resolveImageUrl(page.imagePath)}
                    />
                    <figcaption>หน้าที่ {index + 1}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}
          <button
            className="primary-button app-button app-button--primary"
            onClick={() => void save()}
            type="button"
          >
            {editor.status === 'published'
              ? 'บันทึกและเผยแพร่'
              : 'บันทึก draft'}
          </button>
        </section>
      </div>
    </main>
  );
}
