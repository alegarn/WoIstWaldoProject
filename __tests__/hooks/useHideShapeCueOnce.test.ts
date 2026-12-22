import { act, renderHook, waitFor } from '@testing-library/react-native';

jest.mock('../../utils/localStore', () => require('../helpers/localStoreMock'));

const localStoreMock = jest.requireMock('../../utils/localStore') as {
  getItem: jest.Mock;
  setItem: jest.Mock;
  __store: Map<string, string>;
  __reset: () => void;
};

import useHideShapeCueOnce, {
  resolveHideShapeCueGate,
} from '../../hooks/useHideShapeCueOnce';

const CUE_KEY = 'hideShapeCueSeen';

const flushMicrotasks = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

function renderGate(initialActive: boolean) {
  return renderHook(({ active }: { active: boolean }) => useHideShapeCueOnce(active), {
    initialProps: { active: initialActive },
  });
}

describe('resolveHideShapeCueGate', () => {
  it("resolves 'play' for an active gate with an unseen flag", () => {
    expect(resolveHideShapeCueGate({ active: true, seen: false })).toBe('play');
  });

  it("resolves 'off' for an active gate with a seen flag", () => {
    expect(resolveHideShapeCueGate({ active: true, seen: true })).toBe('off');
  });

  it("resolves 'off' whenever the gate is inactive regardless of the seen flag", () => {
    expect(resolveHideShapeCueGate({ active: false, seen: false })).toBe('off');
    expect(resolveHideShapeCueGate({ active: false, seen: true })).toBe('off');
  });
});

describe('useHideShapeCueOnce', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStoreMock.__reset();
    localStoreMock.getItem.mockReset();
    localStoreMock.setItem.mockReset();
    localStoreMock.getItem.mockImplementation(async (key: string) =>
      localStoreMock.__store.get(key) ?? null
    );
    localStoreMock.setItem.mockImplementation(async (key: string, value: string) => {
      localStoreMock.__store.set(key, value);
    });
  });

  it("returns 'off' immediately in E2E mode with no storage read and no flag write", async () => {
    const previousE2E = process.env.EXPO_PUBLIC_E2E_MODE;
    process.env.EXPO_PUBLIC_E2E_MODE = 'true';
    try {
      const { result } = await renderGate(true);

      expect(result.current).toBe('off');

      await flushMicrotasks();

      expect(result.current).toBe('off');
      expect(localStoreMock.getItem).not.toHaveBeenCalled();
      expect(localStoreMock.setItem).not.toHaveBeenCalledWith(CUE_KEY, expect.any(String));
    } finally {
      process.env.EXPO_PUBLIC_E2E_MODE = previousE2E;
    }
  });

  it("stays 'pending' with no storage read until the first active activation (initial false is not a transition)", async () => {
    const { result, rerender } = await renderGate(false);

    await flushMicrotasks();

    expect(result.current).toBe('pending');
    expect(localStoreMock.getItem).not.toHaveBeenCalled();
    expect(localStoreMock.setItem).not.toHaveBeenCalled();

    await rerender({ active: true });

    await waitFor(() => expect(result.current).toBe('play'));
    expect(localStoreMock.getItem).toHaveBeenCalledTimes(1);
    expect(localStoreMock.setItem).toHaveBeenCalledWith(CUE_KEY, 'true');
  });

  it('writes the seen flag before the gate reads play on first activation (write-then-show)', async () => {
    let resolveWrite!: () => void;
    localStoreMock.setItem.mockImplementationOnce(
      () => new Promise<void>((resolve) => {
        resolveWrite = resolve;
      })
    );

    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });
    await flushMicrotasks();

    expect(localStoreMock.setItem).toHaveBeenCalledWith(CUE_KEY, 'true');
    expect(result.current).toBe('pending');

    await act(async () => {
      resolveWrite();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current).toBe('play');
  });

  it("does not read 'play' while the seen-flag write never settles, then flips once it resolves", async () => {
    let resolveWrite!: () => void;
    localStoreMock.setItem.mockImplementationOnce(
      () => new Promise<void>((resolve) => {
        resolveWrite = resolve;
      })
    );

    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });
    await flushMicrotasks();
    await flushMicrotasks();

    expect(localStoreMock.setItem).toHaveBeenCalledTimes(1);
    expect(result.current).toBe('pending');

    await act(async () => {
      resolveWrite();
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current).toBe('play'));
  });

  it("still reads 'play' when the seen-flag write rejects", async () => {
    localStoreMock.setItem.mockRejectedValueOnce(new Error('write failed'));

    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });

    await waitFor(() => expect(result.current).toBe('play'));
    expect(localStoreMock.setItem).toHaveBeenCalledWith(CUE_KEY, 'true');
  });

  it("fails open to 'play' when the flag read rejects and still attempts the write", async () => {
    localStoreMock.getItem.mockRejectedValueOnce(new Error('read failed'));

    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });

    await waitFor(() => expect(result.current).toBe('play'));
    expect(localStoreMock.setItem).toHaveBeenCalledWith(CUE_KEY, 'true');
  });

  it("reads 'off' without any write when the flag is already seen", async () => {
    localStoreMock.__store.set(CUE_KEY, 'true');

    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });
    await flushMicrotasks();

    expect(result.current).toBe('off');
    expect(localStoreMock.getItem).toHaveBeenCalledTimes(1);
    expect(localStoreMock.setItem).not.toHaveBeenCalled();
  });

  it("latches 'off' on the first active→false transition while pending and ignores the late read resolution with no flag write", async () => {
    let resolveRead!: (value: string | null) => void;
    localStoreMock.getItem.mockImplementationOnce(
      () => new Promise<string | null>((resolve) => {
        resolveRead = resolve;
      })
    );

    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });
    await flushMicrotasks();

    expect(localStoreMock.getItem).toHaveBeenCalledTimes(1);
    expect(resolveRead).toBeInstanceOf(Function);
    expect(result.current).toBe('pending');

    await rerender({ active: false });

    expect(result.current).toBe('off');

    await act(async () => {
      resolveRead(null);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current).toBe('off');
    expect(localStoreMock.setItem).not.toHaveBeenCalled();
  });

  it("latches 'off' on the first active→false transition after play and does not re-read or re-write on re-activation", async () => {
    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });
    await waitFor(() => expect(result.current).toBe('play'));
    expect(localStoreMock.setItem).toHaveBeenCalledWith(CUE_KEY, 'true');

    const readsAfterPlay = localStoreMock.getItem.mock.calls.length;
    const writesAfterPlay = localStoreMock.setItem.mock.calls.length;

    await rerender({ active: false });
    expect(result.current).toBe('off');

    await rerender({ active: true });
    await flushMicrotasks();

    expect(result.current).toBe('off');
    expect(localStoreMock.getItem.mock.calls.length).toBe(readsAfterPlay);
    expect(localStoreMock.setItem.mock.calls.length).toBe(writesAfterPlay);
  });

  it("stays 'off' with zero storage reads or writes when re-activated while a pending-latch read is in flight", async () => {
    let resolveRead!: (value: string | null) => void;
    localStoreMock.getItem.mockImplementationOnce(
      () => new Promise<string | null>((resolve) => {
        resolveRead = resolve;
      })
    );

    const { result, rerender } = await renderGate(false);

    await rerender({ active: true });
    await flushMicrotasks();
    expect(result.current).toBe('pending');

    await rerender({ active: false });
    expect(result.current).toBe('off');

    const readsAtLatch = localStoreMock.getItem.mock.calls.length;
    const writesAtLatch = localStoreMock.setItem.mock.calls.length;

    await rerender({ active: true });
    await flushMicrotasks();

    expect(result.current).toBe('off');
    expect(localStoreMock.getItem.mock.calls.length).toBe(readsAtLatch);
    expect(localStoreMock.setItem.mock.calls.length).toBe(writesAtLatch);

    await act(async () => {
      resolveRead(null);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current).toBe('off');
    expect(localStoreMock.getItem.mock.calls.length).toBe(readsAtLatch);
    expect(localStoreMock.setItem.mock.calls.length).toBe(writesAtLatch);
  });
});
