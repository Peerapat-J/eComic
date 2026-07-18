import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { ContentRepository } from '../../lib/content/contentRepository';
import { CatalogPage } from './CatalogPage';

const repository: ContentRepository = {
  async listPublishedSeries() {
    return [
      {
        id: 'series-1',
        slug: 'energy-school-mission',
        title: 'ห้องเรียนประหยัดพลังงาน',
        description: 'การ์ตูนความรู้เรื่องการใช้แอร์',
        cover_image_path: '/cover.png',
        display_order: 1,
      },
    ];
  },
  async listPublishedEpisodes() {
    return [
      {
        id: 'episode-1',
        series_id: 'series-1',
        slug: 'air-28',
        title: 'ทำไมแอร์ยังขึ้น 28°C!?',
        description: 'คำตอบอยู่ในตอนนี้',
        cover_image_path: '/cover.png',
        episode_number: 1,
        display_order: 1,
      },
      {
        id: 'episode-2',
        series_id: 'series-1',
        slug: 'close-the-door',
        title: 'ปิดประตูให้สนิท',
        description: 'ตอนต่อไปของภารกิจ',
        cover_image_path: '/cover-2.png',
        episode_number: 2,
        display_order: 2,
      },
    ];
  },
  async listPublishedEpisodePages() {
    return [];
  },
};

describe('CatalogPage', () => {
  it('presents a single published series and all of its episodes', async () => {
    render(
      <MemoryRouter>
        <CatalogPage repository={repository} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'ห้องเรียนประหยัดพลังงาน' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'ทำไมแอร์ยังขึ้น 28°C!?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'ปิดประตูให้สนิท' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 ตอน')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'ปก ห้องเรียนประหยัดพลังงาน' }),
    ).toBeInTheDocument();
  });

  it('renders an empty state when no published series exists', async () => {
    render(
      <MemoryRouter>
        <CatalogPage
          repository={{
            ...repository,
            async listPublishedSeries() {
              return [];
            },
          }}
        />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('ยังไม่มีตอนที่เผยแพร่'),
    ).toBeInTheDocument();
  });
});
