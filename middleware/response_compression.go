package middleware

import (
	"compress/gzip"
	"io"
	"net/http"
	"strings"
	"sync"

	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/klauspost/compress/zstd"
	"golang.org/x/net/http/httpguts"
)

type responseEncoder interface {
	io.WriteCloser
	Flush() error
	Reset(io.Writer)
}

var responsesZstdPool = sync.Pool{New: func() any {
	// Keep per-stream memory bounded even with many concurrent SSE responses.
	encoder, err := zstd.NewWriter(nil,
		zstd.WithEncoderConcurrency(1),
		zstd.WithEncoderLevel(zstd.SpeedFastest),
		zstd.WithWindowSize(128<<10),
		zstd.WithLowerEncoderMem(true),
	)
	if err != nil {
		panic(err)
	}
	return encoder
}}

var responsesGzipPool = sync.Pool{New: func() any {
	// Level 2 keeps history across the frequent flushes of small SSE events.
	encoder, err := gzip.NewWriterLevel(io.Discard, 2)
	if err != nil {
		panic(err)
	}
	return encoder
}}

// CompressResponses wraps the HTTP Responses routes outside the relay, so
// reply checks, reporting and protocol conversion still see unencoded data.
func CompressResponses() gin.HandlerFunc {
	return func(c *gin.Context) {
		available := []string{"zstd", "gzip"}
		if httpguts.HeaderValuesContainsToken(c.Request.Header.Values("Cache-Control"), "no-transform") {
			available = nil
		}
		encoding, ok := service.NegotiateResponseEncoding(c.Request.Header.Values("Accept-Encoding"), available...)
		if !ok {
			c.Writer.Header().Add("Vary", "Accept-Encoding")
			c.AbortWithStatus(http.StatusNotAcceptable)
			return
		}

		writer := &responsesWriter{ResponseWriter: c.Writer, encoding: encoding}
		c.Writer = writer
		defer func() {
			c.Writer = writer.ResponseWriter
			if writer.encoder == nil {
				return
			}
			if err := writer.encoder.Close(); err != nil {
				_ = c.Error(err)
				return
			}
			writer.encoder.Reset(io.Discard)
			writer.pool.Put(writer.encoder)
		}()
		c.Next()
	}
}

type responsesWriter struct {
	gin.ResponseWriter
	encoding string
	pool     *sync.Pool
	encoder  responseEncoder
	size     int
	flushErr error
}

func (w *responsesWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

// Gin defers committing the status. Wait for the final response headers,
// including the upstream Content-Type and the relay's own Content-Length.
func (w *responsesWriter) WriteHeaderNow() {
	if w.Written() {
		return
	}
	defer w.ResponseWriter.WriteHeaderNow()

	switch w.Status() {
	case http.StatusOK, http.StatusCreated, http.StatusAccepted:
	default:
		return
	}
	h := w.Header()
	if h.Get("Content-Encoding") != "" || h.Get("Content-Range") != "" ||
		httpguts.HeaderValuesContainsToken(h.Values("Cache-Control"), "no-transform") {
		return
	}
	contentType, _, _ := strings.Cut(h.Get("Content-Type"), ";")
	contentType = strings.ToLower(strings.TrimSpace(contentType))
	if contentType != "text/event-stream" && contentType != "application/json" && !strings.HasSuffix(contentType, "+json") {
		return
	}

	vary := h.Values("Vary")
	if !httpguts.HeaderValuesContainsToken(vary, "*") && !httpguts.HeaderValuesContainsToken(vary, "Accept-Encoding") {
		h.Add("Vary", "Accept-Encoding")
	}
	switch w.encoding {
	case "zstd":
		w.pool = &responsesZstdPool
	case "gzip":
		w.pool = &responsesGzipPool
	default:
		return
	}
	w.encoder = w.pool.Get().(responseEncoder)
	w.encoder.Reset(w.ResponseWriter)
	h.Set("Content-Encoding", w.encoding)
	h.Del("Content-Length")
	h.Del("Content-MD5")
	h.Del("Content-Digest")
	h.Del("Repr-Digest")
	if tag := h.Get("ETag"); strings.HasPrefix(tag, `"`) {
		h.Set("ETag", "W/"+tag)
	}
}

// The relay compares Size before and after terminal writes to decide whether
// retrying is safe. Count accepted bytes even while the encoder buffers them.
func (w *responsesWriter) Size() int {
	if w.encoder == nil {
		return w.ResponseWriter.Size()
	}
	return w.size
}

func (w *responsesWriter) Write(data []byte) (int, error) {
	w.WriteHeaderNow()
	if w.encoder == nil {
		return w.ResponseWriter.Write(data)
	}
	if w.flushErr != nil {
		return 0, w.flushErr
	}
	n, err := w.encoder.Write(data)
	w.size += n
	return n, err
}

func (w *responsesWriter) WriteString(data string) (int, error) {
	return w.Write([]byte(data))
}

func (w *responsesWriter) Flush() {
	w.WriteHeaderNow()
	if w.encoder != nil && w.flushErr == nil {
		w.flushErr = w.encoder.Flush()
	}
	w.ResponseWriter.Flush()
}

// StreamWriteError exposes codec failures hidden by http.Flusher.Flush.
func (w *responsesWriter) StreamWriteError() error { return w.flushErr }
