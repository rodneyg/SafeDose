import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Modal } from 'react-native';
import VolumeErrorModal from './VolumeErrorModal';

const defaultMessage = 'This dose is outside of safe volume thresholds. Please verify vial concentration and protocol.';
const onClose = jest.fn();
const onReEnterVialData = jest.fn();

beforeEach(() => jest.clearAllMocks());

it.each([undefined, null, ''])('shows the default safety message when message is %p', (message) => {
  render(
    <VolumeErrorModal
      visible
      message={message}
      onClose={onClose}
      onReEnterVialData={onReEnterVialData}
    />
  );

  expect(screen.getByText('Warning: Unsafe Dose Volume')).toBeTruthy();
  expect(screen.getByText(defaultMessage)).toBeTruthy();
});

it('shows a cleaned calculation error when a message is provided', () => {
  render(
    <VolumeErrorModal
      visible
      message="VOLUME_THRESHOLD_ERROR: Check the selected syringe."
      onClose={onClose}
      onReEnterVialData={onReEnterVialData}
    />
  );

  expect(screen.getByText('Check the selected syringe.')).toBeTruthy();
  expect(screen.queryByText(defaultMessage)).toBeNull();
});

it('passes visibility through to the native modal and handles a native close request', () => {
  const { UNSAFE_getByType } = render(
    <VolumeErrorModal
      visible={false}
      onClose={onClose}
      onReEnterVialData={onReEnterVialData}
    />
  );

  const modal = UNSAFE_getByType(Modal);
  expect(modal.props.visible).toBe(false);
  fireEvent(modal, 'requestClose');
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('runs the correct callback for each action', () => {
  render(
    <VolumeErrorModal
      visible
      onClose={onClose}
      onReEnterVialData={onReEnterVialData}
    />
  );

  fireEvent.press(screen.getByText('Re-enter Vial Data'));
  expect(onReEnterVialData).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();

  fireEvent.press(screen.getByText('Cancel'));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onReEnterVialData).toHaveBeenCalledTimes(1);
});
