import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { DashboardRepository } from './dashboardRepository';
import { DashboardPage } from './DashboardPage';

const repository: DashboardRepository = {
  async listSeries() {
    return [
      { id: 'series-1', title: 'พลังงาน' },
      { id: 'series-2', title: 'น้ำ' },
    ];
  },
  async listMetrics(seriesId) {
    if (seriesId === 'series-2') return [];
    return [
      {
        series_id: 'series-1',
        series_title: 'พลังงาน',
        episode_id: 'episode-1',
        episode_title: 'ตอนแรก',
        episode_number: 1,
        read_sessions: 10,
        completed_sessions: 7,
        total_active_seconds: 600,
        average_active_seconds: 60,
        average_rating: 4.5,
        rating_count: 2,
      },
    ];
  },
};

describe('DashboardPage', () => {
  it('summarizes anonymous reading data and filters by series', async () => {
    render(
      <MemoryRouter>
        <DashboardPage repository={repository} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('70%')).toBeInTheDocument();
    expect(screen.getByText('4.5 / 5')).toBeInTheDocument();
    expect(screen.getByText('EP. 01 · ตอนแรก')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('กรองตามเรื่องการ์ตูน'), {
      target: { value: 'series-2' },
    });
    expect(
      await screen.findByText('ยังไม่มีตอนที่เผยแพร่หรือสถิติการอ่าน'),
    ).toBeInTheDocument();
  });
});
