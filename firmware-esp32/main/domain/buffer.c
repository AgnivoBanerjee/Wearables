#include "domain/buffer.h"

void reading_buffer_init(reading_buffer_t *buf)
{
    buf->head = 0;
    buf->count = 0;
    buf->dropped = 0;
}

void reading_buffer_push(reading_buffer_t *buf, buffered_reading_t item)
{
    if (buf->count == READING_BUFFER_CAPACITY) {
        /* Full: overwrite the oldest slot and advance head past it —
         * the drop-oldest rule, same as deque(maxlen=capacity).append(). */
        buf->items[buf->head] = item;
        buf->head = (uint16_t)((buf->head + 1) % READING_BUFFER_CAPACITY);
        buf->dropped++;
        return;
    }

    uint16_t tail = (uint16_t)((buf->head + buf->count) % READING_BUFFER_CAPACITY);
    buf->items[tail] = item;
    buf->count++;
}

uint16_t reading_buffer_drain(reading_buffer_t *buf, reading_buffer_visit_fn visit, void *ctx)
{
    uint16_t drained = buf->count;
    for (uint16_t i = 0; i < drained; i++) {
        uint16_t idx = (uint16_t)((buf->head + i) % READING_BUFFER_CAPACITY);
        visit(&buf->items[idx], ctx);
    }
    buf->head = 0;
    buf->count = 0;
    return drained;
}

uint16_t reading_buffer_count(const reading_buffer_t *buf)
{
    return buf->count;
}

uint32_t reading_buffer_dropped_count(const reading_buffer_t *buf)
{
    return buf->dropped;
}
