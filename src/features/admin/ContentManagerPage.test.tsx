import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AdminContentRepository } from './AdminContentRepository';
import { ContentManagerPage } from './ContentManagerPage';

const repository: AdminContentRepository = {
  resolveImageUrl(path) {
    return path;
  },
  async listSeries() {
    return [
      {
        id: 'series-1',
        slug: 'energy',
        title: 'พลังงาน',
        description: null,
        cover_image_path: null,
        display_order: 0,
        status: 'published',
        published_at: null,
        created_at: '',
        updated_at: '',
      },
    ];
  },
  async createSeries(input) {
    return {
      id: 'created-series',
      ...input,
      cover_image_path: null,
      display_order: 0,
      status: 'draft',
      published_at: null,
      created_at: '',
      updated_at: '',
    };
  },
  async setSeriesStatus(seriesId, status) {
    return {
      id: seriesId,
      slug: 'energy',
      title: 'พลังงาน',
      description: null,
      cover_image_path: null,
      display_order: 0,
      status,
      published_at: status === 'published' ? '2026-07-19T00:00:00Z' : null,
      created_at: '',
      updated_at: '',
    };
  },
  async listEpisodes() {
    return [
      {
        id: 'episode-1',
        series_id: 'series-1',
        slug: 'first',
        title: 'ตอนแรก',
        description: null,
        cover_image_path: null,
        episode_number: 1,
        display_order: 0,
        status: 'draft',
      },
    ];
  },
  async listPages() {
    return [
      {
        id: 'page-1',
        episode_id: 'episode-1',
        image_path: 'first.png',
        alt_text: null,
        page_number: 1,
        created_at: '',
        updated_at: '',
      },
      {
        id: 'page-2',
        episode_id: 'episode-1',
        image_path: 'second.png',
        alt_text: null,
        page_number: 2,
        created_at: '',
        updated_at: '',
      },
    ];
  },
  async saveEpisode(input) {
    return {
      ...input,
      id: input.id ?? 'episode-1',
      cover_image_path: input.cover_image_path,
    };
  },
  async deleteEpisode() {},
};

describe('ContentManagerPage', () => {
  it('adds uploads and reorders pages through drag and drop', async () => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:new-page'),
    });
    render(
      <MemoryRouter>
        <ContentManagerPage repository={repository} />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /ตอนแรก/ }));

    expect(await screen.findByText('first.png')).toBeInTheDocument();
    const pageRows = screen.getAllByRole('listitem');
    fireEvent.dragStart(pageRows[1]);
    fireEvent.drop(pageRows[0]);
    expect(
      within(screen.getAllByRole('listitem')[0]).getByText('second.png'),
    ).toBeInTheDocument();

    const file = new File(['page'], 'new-page.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('เพิ่มภาพ'), {
      target: { files: [file] },
    });
    expect(await screen.findByText('new-page.png')).toBeInTheDocument();

    const replacement = new File(['replacement'], 'replacement.webp', {
      type: 'image/webp',
    });
    fireEvent.change(screen.getByLabelText('แทนที่ภาพหน้า 1'), {
      target: { files: [replacement] },
    });
    expect(await screen.findByText('replacement.webp')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'ดูตัวอย่าง' }));
    expect(
      screen.getByRole('img', { name: 'ตัวอย่างหน้าที่ 1' }),
    ).toHaveAttribute('src', 'blob:new-page');
  });

  it('lets an admin create the first series without SQL', async () => {
    const createSeries = vi.fn(async (input) => ({
      id: 'created-series',
      ...input,
      cover_image_path: null,
      display_order: 0,
      status: 'draft' as const,
      published_at: null,
      created_at: '',
      updated_at: '',
    }));
    const emptyRepository: AdminContentRepository = {
      ...repository,
      async listSeries() {
        return [];
      },
      createSeries,
    };

    render(
      <MemoryRouter>
        <ContentManagerPage repository={emptyRepository} />
      </MemoryRouter>,
    );

    fireEvent.change(await screen.findByLabelText('ชื่อเรื่อง'), {
      target: { value: 'ห้องเรียนประหยัดพลังงาน' },
    });
    fireEvent.change(screen.getByLabelText('Slug เรื่อง'), {
      target: { value: 'energy-school-mission' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'สร้างเรื่องการ์ตูน' }));

    expect(createSeries).toHaveBeenCalledWith({
      title: 'ห้องเรียนประหยัดพลังงาน',
      slug: 'energy-school-mission',
      description: null,
    });
    expect(
      await screen.findByRole('option', { name: 'ห้องเรียนประหยัดพลังงาน' }),
    ).toBeInTheDocument();
  });

  it('lets an admin publish a draft series for the public catalog', async () => {
    const setSeriesStatus = vi.fn(repository.setSeriesStatus);
    render(
      <MemoryRouter>
        <ContentManagerPage
          repository={{
            ...repository,
            async listSeries() {
              const [item] = await repository.listSeries();
              return [{ ...item, status: 'draft', published_at: null }];
            },
            setSeriesStatus,
          }}
        />
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'เผยแพร่เรื่อง' }),
    );

    expect(setSeriesStatus).toHaveBeenCalledWith('series-1', 'published');
    expect(
      await screen.findByRole('button', { name: 'ย้ายเรื่องกลับ Draft' }),
    ).toBeInTheDocument();
  });
});
