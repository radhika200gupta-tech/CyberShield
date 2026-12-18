export function classifyQrCameraError(error) {
  const kind = error?.kind;
  const name = error?.name;

  if (
    kind === 'permission-denied' ||
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError'
  ) {
    return 'permission-denied';
  }
  if (kind === 'no-camera' || name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'no-camera';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'in-use';
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'overconstrained';
  }
  if (name === 'NotSupportedError' || error?.code === 'CAMERA_UNSUPPORTED') {
    return 'unsupported';
  }
  return 'unknown';
}
