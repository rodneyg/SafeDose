import { act, render, screen } from '@testing-library/react-native';
import ProtocolSchedulePreview from './ProtocolSchedulePreview';

it('removes a dose after its scheduled time passes and clears the timer on unmount', () => {
  jest.useFakeTimers();
  const start = new Date('2026-11-30T10:00:00');
  jest.setSystemTime(start.getTime() - 1_000);
  const view = render(<ProtocolSchedulePreview start={start} frequency={7} offsets={{}} onChange={jest.fn()} />);

  expect(screen.getByText('First dose')).toBeTruthy();
  act(() => { jest.advanceTimersByTime(1_000); });
  expect(screen.queryByText('First dose')).toBeNull();

  view.unmount();
  expect(jest.getTimerCount()).toBe(0);
  jest.useRealTimers();
});
