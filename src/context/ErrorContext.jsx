import { useCallback, useMemo, useState } from "react";
import { ErrorContext } from "./error-context";

export function ErrorProvider({ children }) {
  const [globalError, setGlobalError] = useState(null);

  const triggerError = useCallback((message) => setGlobalError({ message }), []);
  const clearError = useCallback(() => setGlobalError(null), []);
  const value = useMemo(
    () => ({ globalError, triggerError, clearError }),
    [globalError, triggerError, clearError],
  );

  return (
    <ErrorContext.Provider value={value}>
      {children}
    </ErrorContext.Provider>
  );
}
