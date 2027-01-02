/**
 * Last line of defence for JavaScript errors that no try/catch reached.
 *
 * In production we journal the error and keep running instead of showing Android's
 * "app keeps stopping" dialog. In development the original red-box handler runs so
 * bugs stay visible while building.
 */
import { recordError } from '@/utils/errorLog';

type ErrorUtilsLike = {
  getGlobalHandler?: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};

let installed = false;

export function installGlobalErrorHandler(isDevelopment: boolean): void {
  if (installed) return;
  const errorUtils = (globalThis as unknown as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!errorUtils?.setGlobalHandler) return;

  const previous = errorUtils.getGlobalHandler?.();
  errorUtils.setGlobalHandler((error, isFatal) => {
    recordError(isFatal ? 'fatal' : 'uncaught', error);
    if (isDevelopment && previous) {
      previous(error, isFatal);
      return;
    }
    if (isDevelopment) {
      // eslint-disable-next-line no-console
      console.error(error);
    }
  });
  installed = true;
}

/** Test seam. */
export function resetGlobalErrorHandlerForTests(): void {
  installed = false;
}
