import { replayHideShapeCue } from '../utils/replayHideShapeCue';

type Deps = {
  setSeen: (v: boolean) => Promise<unknown>;
  navigate: (name: string) => void;
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function drainMicrotasks(): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

function makeDeps(setSeenImpl?: (v: boolean) => Promise<unknown>) {
  const setSeen = jest.fn(setSeenImpl ?? (() => Promise.resolve()));
  const navigate = jest.fn();
  return { setSeen, navigate } as const;
}

describe('replayHideShapeCue', () => {
  it('does not navigate until the setSeen promise settles', async () => {
    const deferred = createDeferred<void>();
    const { setSeen, navigate } = makeDeps(() => deferred.promise);
    const result = replayHideShapeCue({ setSeen, navigate });

    await drainMicrotasks();
    expect(setSeen).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();

    deferred.resolve(undefined);
    await drainMicrotasks();
    expect(navigate).toHaveBeenCalledTimes(1);

    await result;
  });

  it('clears the flag: setSeen is invoked exactly once with false', async () => {
    const { setSeen, navigate } = makeDeps();
    await replayHideShapeCue({ setSeen, navigate });
    expect(setSeen).toHaveBeenCalledTimes(1);
    expect(setSeen).toHaveBeenCalledWith(false);
  });

  it('navigates exactly once to HidingPathScreen', async () => {
    const { setSeen, navigate } = makeDeps();
    await replayHideShapeCue({ setSeen, navigate });
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('HidingPathScreen');
  });

  it('still navigates and resolves when setSeen rejects', async () => {
    const { setSeen, navigate } = makeDeps(() =>
      Promise.reject(new Error('storage down'))
    );
    await expect(replayHideShapeCue({ setSeen, navigate })).resolves.toBeUndefined();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('HidingPathScreen');
  });

  it('invokes each dependency exactly once per call', async () => {
    for (let call = 0; call < 2; call += 1) {
      const { setSeen, navigate } = makeDeps();
      await replayHideShapeCue({ setSeen, navigate });
      expect(setSeen).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledTimes(1);
    }
  });
});
