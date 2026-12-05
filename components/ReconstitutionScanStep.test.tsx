import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import ReconstitutionScanStep from './ReconstitutionScanStep';

let mockIsMobileWeb = false;

jest.mock('../lib/utils', () => ({
  get isMobileWeb() {
    return mockIsMobileWeb;
  },
}));

jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    CameraView: React.forwardRef((props: Record<string, unknown>, ref: React.Ref<unknown>) => (
      <View ref={ref} testID="camera-view" {...props} />
    )),
  };
});

jest.mock('lucide-react-native', () => ({
  Camera: () => null,
  AlertCircle: () => null,
}));

const grantedPermission = { granted: true } as never;
const deniedPermission = { granted: false } as never;

const createProps = (
  overrides: Partial<React.ComponentProps<typeof ReconstitutionScanStep>> = {},
): React.ComponentProps<typeof ReconstitutionScanStep> => ({
  cameraRef: React.createRef(),
  permission: grantedPermission,
  requestPermission: jest.fn().mockResolvedValue(grantedPermission),
  isProcessing: false,
  error: null,
  onCapture: jest.fn(),
  webCameraStream: null,
  ...overrides,
});

describe('ReconstitutionScanStep', () => {
  beforeEach(() => {
    mockIsMobileWeb = false;
  });

  it.each([
    ['not loaded', null],
    ['denied', deniedPermission],
  ])('shows the permission request when permission is %s', (_label, permission) => {
    const requestPermission = jest.fn().mockResolvedValue(grantedPermission);
    const screen = render(
      <ReconstitutionScanStep {...createProps({ permission, requestPermission })} />,
    );

    expect(screen.getByText('Camera Permission Required')).toBeTruthy();
    expect(screen.queryByText('Scan Vial Label')).toBeNull();

    fireEvent.press(screen.getByText('Grant Camera Access'));
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it('renders the native camera and captures a label when ready', () => {
    const onCapture = jest.fn();
    const cameraRef = React.createRef<never>();
    const screen = render(
      <ReconstitutionScanStep {...createProps({ cameraRef, onCapture })} />,
    );

    const camera = screen.getByTestId('camera-view');
    expect(camera.props.facing).toBe('back');
    expect(camera.props.autofocus).toBe('on');
    expect(screen.getByText('Center the vial label in the frame')).toBeTruthy();

    fireEvent.press(screen.getByText('Capture Label'));
    expect(onCapture).toHaveBeenCalledTimes(1);
  });

  it('announces scan errors without hiding the camera controls', () => {
    const screen = render(
      <ReconstitutionScanStep {...createProps({ error: 'The vial label could not be read.' })} />,
    );

    const alert = screen.getByRole('alert');
    expect(alert.props.children).toBe('The vial label could not be read.');
    expect(screen.getByText('Capture Label')).toBeTruthy();
  });

  it('disables capture and shows progress while processing', () => {
    const onCapture = jest.fn();
    const screen = render(
      <ReconstitutionScanStep {...createProps({ isProcessing: true, onCapture })} />,
    );

    const processingLabel = screen.getByText('Processing...');
    expect(screen.queryByText('Capture Label')).toBeNull();

    fireEvent.press(processingLabel);
    expect(onCapture).not.toHaveBeenCalled();
  });

  it('uses the web video preview instead of CameraView on mobile web with a stream', () => {
    mockIsMobileWeb = true;
    const stream = {} as MediaStream;
    const screen = render(
      <ReconstitutionScanStep {...createProps({ webCameraStream: stream })} />,
    );

    const video = screen.UNSAFE_getByType('video' as never);
    expect(video.props.autoPlay).toBe(true);
    expect(video.props.playsInline).toBe(true);
    expect(video.props.muted).toBe(true);
    expect(screen.queryByTestId('camera-view')).toBeNull();
  });
});
