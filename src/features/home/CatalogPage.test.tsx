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
    expect(screen.getAllByText('2 ตอน')).toHaveLength(3);
    expect(screen.getByText('ตอนที่ 2')).toBeInTheDocument();
    expect(screen.queryByText('3–5 หน้า')).not.toBeInTheDocument();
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

  it('uses the first available episode cover when the series has no cover', async () => {
    render(
      <MemoryRouter>
        <CatalogPage
          repository={{
            ...repository,
            async listPublishedSeries() {
              return [
                {
                  ...(await repository.listPublishedSeries())[0]!,
                  cover_image_path: null,
                },
              ];
            },
          }}
        />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('img', {
        name: 'ปก ห้องเรียนประหยัดพลังงาน',
      }),
    ).toHaveAttribute('src', '/cover.png');
  });

  it('shows every published series instead of only the first one', async () => {
    render(
      <MemoryRouter>
        <CatalogPage
          repository={{
            ...repository,
            async listPublishedSeries() {
              return [
                ...(await repository.listPublishedSeries()),
                {
                  id: 'series-2',
                  slug: 'water-mission',
                  title: 'ภารกิจประหยัดน้ำ',
                  description: 'การ์ตูนเรื่องน้ำ',
                  cover_image_path: null,
                  display_order: 2,
                },
              ];
            },
            async listPublishedEpisodes(seriesSlug) {
              return seriesSlug === 'water-mission'
                ? [
                    {
                      id: 'episode-water',
                      series_id: 'series-2',
                      slug: 'save-water',
                      title: 'ใช้น้ำอย่างพอดี',
                      description: 'ตอนประหยัดน้ำ',
                      cover_image_path: null,
                      episode_number: 1,
                      display_order: 1,
                    },
                  ]
                : repository.listPublishedEpisodes(seriesSlug);
            },
          }}
        />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'ภารกิจประหยัดน้ำ' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'ใช้น้ำอย่างพอดี' }),
    ).toBeInTheDocument();
  });
});
