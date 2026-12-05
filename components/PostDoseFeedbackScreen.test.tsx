import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import PostDoseFeedbackScreen from './PostDoseFeedbackScreen';
import { ANALYTICS_EVENTS, logAnalyticsEvent } from '../lib/analytics';
import { FeedbackContextType } from '../types/feedback';

jest.mock('lucide-react-native', () => ({
  CheckCircle: 'CheckCircle',
  ChevronRight: 'ChevronRight',
  X: 'X',
}));
jest.mock('../lib/analytics', () => ({
  ANALYTICS_EVENTS: {
    FEEDBACK_SUBMITTED: 'feedback_submitted',
    FEEDBACK_SKIPPED: 'feedback_skipped',
  },
  logAnalyticsEvent: jest.fn(),
}));

const baseContext: FeedbackContextType = {
  nextAction: 'new_dose',
  doseInfo: {
    substanceName: 'Test medicine',
    doseValue: 1,
    unit: 'mg',
    calculatedVolume: 0.1,
  },
};

function renderScreen(context: FeedbackContextType = baseContext) {
  const onSubmit = jest.fn();
  const onSkip = jest.fn();
  const screen = render(
    <PostDoseFeedbackScreen
      context={context}
      onSubmit={onSubmit}
      onSkip={onSkip}
      isMobileWeb={false}
    />,
  );

  return { onSkip, onSubmit, screen };
}

describe('PostDoseFeedbackScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('starts without a submit action and skips to the context next action', () => {
    const { onSkip, onSubmit, screen } = renderScreen();

    expect(screen.queryByText('Submit & continue to new dose')).toBeNull();
    fireEvent.press(screen.getByText('Skip & continue to new dose'));

    expect(logAnalyticsEvent).toHaveBeenCalledWith(ANALYTICS_EVENTS.FEEDBACK_SKIPPED);
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a selected response without notes and records its analytics type', () => {
    const { onSubmit, screen } = renderScreen({ ...baseContext, nextAction: 'scan_again' });

    fireEvent.press(screen.getByText('Mild side effects'));
    fireEvent.press(screen.getByText('Submit & continue to scan again'));

    expect(logAnalyticsEvent).toHaveBeenCalledWith(ANALYTICS_EVENTS.FEEDBACK_SUBMITTED, {
      feedbackType: 'mild_side_effects',
    });
    expect(onSubmit).toHaveBeenCalledWith('mild_side_effects', undefined);
  });

  it('shows the optional notes branch and trims notes before submission', () => {
    const { onSubmit, screen } = renderScreen();

    fireEvent.press(screen.getByText('Something felt wrong'));
    const input = screen.getByPlaceholderText('Brief description of what felt wrong...');
    fireEvent.changeText(input, '  Felt dizzy  ');

    expect(screen.getByText('14/200')).toBeTruthy();
    fireEvent.press(screen.getByText('Submit & continue to new dose'));
    expect(onSubmit).toHaveBeenCalledWith('something_wrong', 'Felt dizzy');
  });

  it('hides and clears notes after changing to a response that does not accept them', () => {
    const { onSubmit, screen } = renderScreen();

    fireEvent.press(screen.getByText('Something felt wrong'));
    fireEvent.changeText(
      screen.getByPlaceholderText('Brief description of what felt wrong...'),
      'Temporary note',
    );
    fireEvent.press(screen.getByText('Great'));

    expect(screen.queryByPlaceholderText('Brief description of what felt wrong...')).toBeNull();
    fireEvent.press(screen.getByText('Submit & continue to new dose'));
    expect(onSubmit).toHaveBeenCalledWith('great', undefined);
  });
});
