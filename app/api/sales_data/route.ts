export async function POST(req: Request): Promise<Response> {
    const requestId = Math.random().toString(36).substring(2, 15);
    const startTime = Date.now();

    try {
        console.log(`[${requestId}] Starting sales_data request at ${new Date().toISOString()}`);

        // Parse request body
        let requestBody: unknown;
        try {
            requestBody = await req.json();
        } catch (parseError) {
            console.error(`[${requestId}] Failed to parse request body:`, parseError);
            return new Response(JSON.stringify({
                error: 'Invalid JSON in request body',
                details: parseError instanceof Error ? parseError.message : 'Unknown parsing error',
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const { heatmap_data_id } = (requestBody ?? {}) as { heatmap_data_id?: string };

        if (!heatmap_data_id) {
            console.warn(`[${requestId}] Missing or invalid sql parameter`);
            return new Response(JSON.stringify({
                error: 'Missing required parameter: heatmap_data_id',
                details: 'Request body must contain a non-empty "heatmap_data_id" string field',
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const backendBase = (process.env.PY_BACKEND_URL || 'http://localhost:8084').replace(/\/$/, '');
        const backendUrl = `${backendBase}/get_sales_data`;

        console.log(`[${requestId}] Forwarding to backend: ${backendUrl}`);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

        let backendRes: Response;
        try {
            backendRes = await fetch(backendUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({ heatmap_data_id }),
                signal: controller.signal,
                cache: 'no-store'
            });
        } catch (fetchError) {
            clearTimeout(timeoutId);
            if (fetchError instanceof Error && fetchError.name === 'AbortError') {
                console.error(`[${requestId}] Backend request timed out after 30 seconds`);
                return new Response(JSON.stringify({
                    error: 'Backend request timeout',
                    details: 'The backend service did not respond within 30 seconds',
                    requestId,
                    timestamp: new Date().toISOString()
                }), {
                    status: 504,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            console.error(`[${requestId}] Failed to connect to backend:`, fetchError);
            return new Response(JSON.stringify({
                error: 'Backend connection failed',
                details: fetchError instanceof Error ? fetchError.message : 'Unknown connection error',
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        clearTimeout(timeoutId);

        if (!backendRes.ok) {
            const errorText = await backendRes.text().catch(() => 'Unable to read error response');
            console.error(`[${requestId}] Backend returned ${backendRes.status} ${backendRes.statusText}`);
            return new Response(JSON.stringify({
                error: 'Backend service error',
                details: `Backend returned ${backendRes.status}: ${backendRes.statusText}`,
                backendError: errorText,
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 502,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Try to parse JSON; if it fails, return text as-is in a wrapper
        let payload: unknown;
        try {
            payload = await backendRes.json();
        } catch (_e) {
            const text = await backendRes.text().catch(() => '');
            payload = { raw: text };
        }

        const responseTime = Date.now() - startTime;
        console.log(`[${requestId}] sales_data completed in ${responseTime}ms`);

        return new Response(JSON.stringify(payload), {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-cache, no-transform',
                'X-Request-ID': requestId,
                'X-Response-Time': `${responseTime}ms`
            }
        });
    } catch (err) {
        const responseTime = Date.now() - startTime;
        console.error(`[${requestId}] Unexpected error after ${responseTime}ms:`, err);

        let details = 'An unexpected error occurred';
        let status = 500;
        if (err instanceof Error) {
            details = err.message;
        }

        return new Response(JSON.stringify({
            error: 'Internal server error',
            details,
            requestId,
            timestamp: new Date().toISOString(),
            responseTime: `${responseTime}ms`
        }), {
            status,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

export function OPTIONS(): Response {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        }
    });
}

