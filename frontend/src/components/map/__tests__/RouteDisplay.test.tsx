import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import RouteDisplay from '../RouteDisplay';
import type { RouteData } from '../../../api/routingApi';

vi.mock('react-leaflet', () => ({
  Polyline: ({ children }: { children?: ReactNode }) => (
    <div data-testid="polyline">{children}</div>
  ),
  Tooltip: ({ children }: { children?: ReactNode }) => (
    <div data-testid="tooltip">{children}</div>
  ),
}));

describe('RouteDisplay', () => {
  it('transitions from null routeData to active routeData without hook-order crash', () => {
    const { rerender, container } = render(<RouteDisplay routeData={null} />);
    expect(container.firstChild).toBeNull();

    const activeRoute: RouteData = {
      coordinates: [
        [13.412, 121.18],
        [13.422, 121.19],
      ],
      distance: 1500,
      duration: 180,
    };

    rerender(<RouteDisplay routeData={activeRoute} />);
    expect(screen.getByTestId('tooltip')).toHaveTextContent(/km$|m$/);

    rerender(<RouteDisplay routeData={null} />);
    expect(container.firstChild).toBeNull();
  });
});
