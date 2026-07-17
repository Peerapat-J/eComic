import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ContentRepository } from '../../lib/content/contentRepository';
import { ReaderPage } from './ReaderPage';

const repository: ContentRepository = {
  async listPublishedSeries() {
    return [];
  },
  async listPublishedEpisodes() {
    return [
      {
        id: 'air-28',
        series_id: 'energy-school-mission',
        slug: 'why-is-the-air-conditioner-still-28',
        title: 'ทำไมแอร์ยังขึ้น 28°C!?',
        description: null,
        cover_image_path: null,
        episode_number: 1,
        display_order: 1,
      },
    ];
  },
  async listPublishedEpisodePages() {
    return [
      {
        id: 'page-1',
        episode_id: 'air-28',
        image_path: '/page-1.png',
        alt_text: 'หน้าหนึ่ง',
        page_number: 1,
      },
      {
        id: 'page-2',
        episode_id: 'air-28',
        image_path: '/page-2.png',
        alt_text: 'หน้าสอง',
        page_number: 2,
      },
    ];
  },
};

describe('ReaderPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps the current page while changing modes', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/series/energy-school-mission/episodes/why-is-the-air-conditioner-still-28',
        ]}
      >
        <Routes>
          <Route
            path="/series/:seriesSlug/episodes/:episodeSlug"
            element={<ReaderPage repository={repository} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'ทำไมแอร์ยังขึ้น 28°C!?' });
    fireEvent.click(screen.getByRole('button', { name: 'หน้าถัดไป' }));
    expect(screen.getByLabelText('หน้าปัจจุบัน 2 จาก 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Horizontal Slide' }));
    expect(
      screen.getByRole('button', { name: 'Horizontal Slide' }),
    ).toHaveClass('is-active');
    expect(screen.getByLabelText('หน้าปัจจุบัน 2 จาก 2')).toBeInTheDocument();
  });
});
