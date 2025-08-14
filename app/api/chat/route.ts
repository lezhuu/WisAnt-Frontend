export async function POST(req: Request): Promise<Response> {
    const requestId = Math.random().toString(36).substring(2, 15);
    const startTime = Date.now();

    try {
        console.log(`[${requestId}] Starting chat request at ${new Date().toISOString()}`);

        // Parse request body with detailed error handling
        let requestBody;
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

        const { text } = requestBody as { text?: string };

        // Validate text parameter
        if (!text) {
            console.warn(`[${requestId}] Missing text parameter in request`);
            return new Response(JSON.stringify({
                error: 'Missing required parameter: text',
                details: 'Request body must contain a "text" field',
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (typeof text !== 'string') {
            console.warn(`[${requestId}] Invalid text type: ${typeof text}, expected string`);
            return new Response(JSON.stringify({
                error: 'Invalid parameter type',
                details: `Expected "text" to be a string, got ${typeof text}`,
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (text.trim().length === 0) {
            console.warn(`[${requestId}] Empty text parameter provided`);
            return new Response(JSON.stringify({
                error: 'Empty text parameter',
                details: 'Text parameter cannot be empty or only whitespace',
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        console.log(`[${requestId}] Validated request - text length: ${text.length} characters`);
        console.log(`[${requestId}] Connecting to backend at: http://localhost:8080/chat/stream`);

        const backendBase = (process.env.PY_BACKEND_URL || 'http://localhost:8084').replace(/\/$/, '');
        const backendUrl = `${backendBase}/chat/stream`;

        // Backend connection with timeout and detailed error handling
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

        let backendRes;
        try {
            backendRes = await fetch(backendUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'text/event-stream'
                },
                body: JSON.stringify({ text }),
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

        // Check backend response status
        if (!backendRes.ok) {
            const errorText = await backendRes.text().catch(() => 'Unable to read error response');
            console.error(`[${requestId}] Backend returned error status: ${backendRes.status} ${backendRes.statusText}`);
            console.error(`[${requestId}] Backend error details:`, errorText);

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

        if (!backendRes.body) {
            console.error(`[${requestId}] Backend response has no body`);
            return new Response(JSON.stringify({
                error: 'Backend response error',
                details: 'Backend response is missing response body',
                requestId,
                timestamp: new Date().toISOString()
            }), {
                status: 502,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        console.log(`[${requestId}] Successfully connected to backend, starting stream processing`);

        // Transform backend SSE into discrete JSON chunks for the frontend
        const stream = new ReadableStream({
            async start(controller) {
                const reader = backendRes.body!.getReader();
                const textDecoder = new TextDecoder();
                const textEncoder = new TextEncoder();
                let sseBuffer = '';
                let bytesProcessed = 0;
                let chunksProcessed = 0;

                const flushSseEvents = () => {
                    // Split by SSE event separator (handles both \n\n and \r\n\r\n)
                    // Process all complete events currently in the buffer
                    while (true) {
                        const lfIndex = sseBuffer.indexOf('\n\n');
                        const crlfIndex = sseBuffer.indexOf('\r\n\r\n');
                        let sepIndex = -1;
                        let sepLength = 2;
                        if (lfIndex !== -1 && (crlfIndex === -1 || lfIndex < crlfIndex)) {
                            sepIndex = lfIndex;
                            sepLength = 2;
                        } else if (crlfIndex !== -1) {
                            sepIndex = crlfIndex;
                            sepLength = 4;
                        }
                        if (sepIndex === -1) break;

                        const rawEvent = sseBuffer.slice(0, sepIndex);
                        sseBuffer = sseBuffer.slice(sepIndex + sepLength);

                        const lines = rawEvent.split(/\r?\n/);
                        let dataLines: string[] = [];
                        for (const line of lines) {
                            if (line.startsWith('data:')) {
                                dataLines.push(line.slice(5).trimStart());
                            }
                        }

                        if (dataLines.length === 0) {
                            continue;
                        }

                        const dataPayload = dataLines.join('\n');

                        // Try to ensure a single well-formed JSON object per chunk
                        try {
                            const parsed = JSON.parse(dataPayload);
                            const jsonStr = JSON.stringify(parsed) + "\n"; // NDJSON line
                            controller.enqueue(textEncoder.encode(jsonStr));
                            chunksProcessed++;
                        } catch (_e) {
                            // Not JSON - wrap it in a custom envelope to keep client-side parsing stable
                            const wrapped = JSON.stringify({ event: 'custom', content: dataPayload }) + "\n"; // NDJSON line
                            controller.enqueue(textEncoder.encode(wrapped));
                            chunksProcessed++;
                        }
                    }
                };

                try {
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) {
                            // Flush any remaining decoded text
                            if (sseBuffer.length > 0) {
                                flushSseEvents();
                            }
                            console.log(`[${requestId}] Stream completed - processed ${chunksProcessed} events, ${bytesProcessed} bytes`);
                            break;
                        }
                        if (value) {
                            bytesProcessed += value.length;
                            sseBuffer += textDecoder.decode(value, { stream: true });
                            flushSseEvents();
                        }
                    }
                } catch (streamError) {
                    console.error(`[${requestId}] Error during stream processing:`, streamError);
                    controller.error(streamError);
                } finally {
                    try {
                        controller.close();
                        reader.releaseLock();
                    } catch (cleanupError) {
                        console.error(`[${requestId}] Error during stream cleanup:`, cleanupError);
                    }
                }
            },
            cancel() {
                console.log(`[${requestId}] Stream cancelled by client`);
                try {
                    (backendRes.body as any)?.cancel?.()
                } catch (cancelError) {
                    console.error(`[${requestId}] Error cancelling backend stream:`, cancelError);
                }
            }
        });

        const responseTime = Date.now() - startTime;
        console.log(`[${requestId}] Request completed successfully in ${responseTime}ms`);

        return new Response(stream, {
            status: 200,
            headers: {
                // We output NDJSON (one JSON object per line), not raw SSE
                'Content-Type': 'application/x-ndjson; charset=utf-8',
                'Cache-Control': 'no-cache, no-transform',
                'Connection': 'keep-alive',
                'X-Request-ID': requestId,
                'X-Response-Time': `${responseTime}ms`
            }
        });

    } catch (err) {
        const responseTime = Date.now() - startTime;
        console.error(`[${requestId}] Unexpected error after ${responseTime}ms:`, err);

        // Determine if this is a known error type
        let errorDetails = 'An unexpected error occurred';
        let statusCode = 500;

        if (err instanceof Error) {
            errorDetails = err.message;

            // Handle specific error types
            if (err.name === 'TypeError') {
                statusCode = 400;
                errorDetails = `Type error: ${err.message}`;
            } else if (err.name === 'RangeError') {
                statusCode = 400;
                errorDetails = `Range error: ${err.message}`;
            }
        }

        return new Response(JSON.stringify({
            error: 'Internal server error',
            details: errorDetails,
            requestId,
            timestamp: new Date().toISOString(),
            responseTime: `${responseTime}ms`
        }), {
            status: statusCode,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

export function OPTIONS(): Response {
    // Basic CORS/preflight support if needed
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        }
    })
}

