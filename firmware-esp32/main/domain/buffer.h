/* Bounded ring buffer for readings collected while disconnected. Ports
 * firmware-simulator/domain/buffer.py's ReadingBuffer: oldest-dropped-
 * when-full is a business rule about acceptable data loss for an
 * intermittently-connected device (docs/01 §5), not an I/O concern —
 * domain, not adapter, same as the Python original, and has no knowledge
 * of what will drain it.
 *
 * The Python version is generic over one reading type at a time (a
 * type-parameterized deque); this MCU port needs one buffer holding a mix
 * of all four reading kinds in arrival order (matching
 * SamplingUseCase._buffer, which is one ReadingBuffer shared across
 * heart-rate/step/battery/status readings) — hence the tagged union
 * below instead of C++-style generics, which C doesn't have. Fixed
 * capacity, no dynamic allocation, same MCU constraint as domain/models.h.
 */
#ifndef DOMAIN_BUFFER_H
#define DOMAIN_BUFFER_H

#include <stdint.h>

#include "domain/models.h"

#define READING_BUFFER_CAPACITY 500

typedef enum {
    BUFFERED_HEART_RATE,
    BUFFERED_BATTERY,
    BUFFERED_STEP,
    BUFFERED_DEVICE_STATUS,
} buffered_reading_type_t;

typedef struct {
    buffered_reading_type_t type;
    union {
        heart_rate_reading_t heart_rate;
        battery_reading_t battery;
        step_reading_t step;
        device_status_reading_t device_status;
    } value;
} buffered_reading_t;

typedef struct {
    buffered_reading_t items[READING_BUFFER_CAPACITY];
    uint16_t head;  /* index of the oldest held item */
    uint16_t count; /* items currently held, <= READING_BUFFER_CAPACITY */
    uint32_t dropped;
} reading_buffer_t;

void reading_buffer_init(reading_buffer_t *buf);

/* Push, dropping the oldest item (and counting it) if already at
 * capacity — same semantics as Python's deque(maxlen=capacity). */
void reading_buffer_push(reading_buffer_t *buf, buffered_reading_t item);

/* Visits every held item in FIFO (oldest-first) order via callback, then
 * clears the buffer — the callback shape avoids needing a second
 * capacity-sized array on the caller's stack just to receive the drained
 * list, which is what Python's drain() -> list[T] does safely with a GC
 * behind it but would be wasteful of static RAM here. Returns the number
 * of items visited. */
typedef void (*reading_buffer_visit_fn)(const buffered_reading_t *item, void *ctx);
uint16_t reading_buffer_drain(reading_buffer_t *buf, reading_buffer_visit_fn visit, void *ctx);

uint16_t reading_buffer_count(const reading_buffer_t *buf);
uint32_t reading_buffer_dropped_count(const reading_buffer_t *buf);

#endif /* DOMAIN_BUFFER_H */
