// A server restart can briefly break polling. Only retry GETs for the same job.
// Retrying the upload could create a second build.
export async function pollBuild(url: string, headers?: HeadersInit, stopped?: () => boolean): Promise<Response> {
  const delays = [300, 600, 1200, 2400, 4800];
  for (let attempt = 0; ; attempt++) {
    if (stopped?.()) throw new DOMException('Stopped polling', 'AbortError');
    try {
      const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(6000) });
      if (response.status < 500 || attempt === delays.length) return response;
    } catch (error) {
      if (attempt === delays.length) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, delays[attempt]));
  }
}
