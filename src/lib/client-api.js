/**
 * Small fetch wrapper for client components.
 * Throws ApiClientError with the server's { error: { code, message } } so
 * callers can show `error.message` in a toast and `error.fields` inline.
 */
export class ApiClientError extends Error {
  constructor({ code, message, status, details }) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
    this.fields = details?.fields ?? null;
  }
}

export async function apiFetch(url, { method = "GET", body, signal } = {}) {
  let response;
  try {
    response = await fetch(url, {
      method,
      signal,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiClientError({
      code: "NETWORK_ERROR",
      message: "Network error. Check your connection and try again.",
      status: 0,
    });
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiClientError({
      code: data?.error?.code ?? "HTTP_ERROR",
      message: data?.error?.message ?? `Request failed (${response.status}).`,
      status: response.status,
      details: data?.error?.details,
    });
  }
  return data;
}

/**
 * Upload a FormData body with progress (fetch has no upload progress events).
 * @param {(percent: number) => void} onProgress
 */
export function uploadWithProgress(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      const data = xhr.response;
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else
        reject(
          new ApiClientError({
            code: data?.error?.code ?? "HTTP_ERROR",
            message: data?.error?.message ?? `Upload failed (${xhr.status}).`,
            status: xhr.status,
            details: data?.error?.details,
          })
        );
    };
    xhr.onerror = () =>
      reject(new ApiClientError({ code: "NETWORK_ERROR", message: "Upload failed. Check your connection.", status: 0 }));
    xhr.send(formData);
  });
}

/** Copy server field errors into react-hook-form. */
export function applyFieldErrors(error, setError) {
  if (!error?.fields) return false;
  for (const [name, message] of Object.entries(error.fields)) {
    setError(name, { type: "server", message });
  }
  return true;
}
