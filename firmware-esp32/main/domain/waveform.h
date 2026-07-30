/* Signal models: heart-rate waveform and step cadence. Ports
 * firmware-simulator/domain/waveform.py's algorithm exactly — same
 * baseline/activity-epoch/jitter/smoothing model, same cadence-with-
 * fractional-accumulator model — as a from-scratch C implementation, not
 * shared code (a microcontroller can't run Python; docs/09 §8's "two
 * independent implementations of one shared spec" principle applies here
 * exactly as it does to the GATT codec).
 *
 * One real, disclosed divergence: the PRNG. Python's random.Random()
 * is Mersenne Twister; this file uses xorshift32 (a few lines of C, no
 * library dependency, fine statistical quality for "looks like a real
 * signal, not a sawtooth"). The two will never produce bit-identical
 * sequences for the same seed — that was never the goal. What has to
 * match, and does, is the *shape*: baseline range, activity-chance-per-
 * tick, ramp profile, jitter range, smoothing factor.
 *
 * Both tick() functions advance by an elapsed-seconds argument with no
 * knowledge of wall-clock or the timer that's driving them — same
 * reproducible-from-a-seed, testable-with-no-real-time-passing property
 * the Python dataclasses have, and still true here even though nothing
 * in this project unit-tests C yet.
 */
#ifndef DOMAIN_WAVEFORM_H
#define DOMAIN_WAVEFORM_H

#include <stdbool.h>
#include <stdint.h>

#include "domain/control.h"

typedef struct {
    uint32_t state;
} wearable_rng_t;

typedef struct {
    int baseline_min;
    int baseline_max;
    int activity_peak;
    float activity_chance_per_tick;
    int sleep_hr;

    wearable_rng_t rng;
    float baseline;
    float current;
    bool in_activity;
    float activity_elapsed;
    float activity_duration;

    /* Set via waveform_set_forced_mode() from a SET_ACTIVITY_MODE Control
     * Point write (application/sampling.c) — overrides the natural
     * probabilistic activity epochs below, same role as
     * WaveformGenerator._forced_mode in the Python simulator. There's no
     * wire value for "clear the override back to natural" (activity_mode_t
     * only has REST/WORKOUT/SLEEP) — matching the demo control panel's
     * actual three buttons, so mode_forced only ever goes true, never
     * back to false, once set. */
    bool mode_forced;
    activity_mode_t forced_mode;
} waveform_generator_t;

/* Seeds with project defaults (baseline 62-75, activity_peak 150,
 * activity_chance_per_tick 0.01, sleep_hr 52) matching
 * WaveformGenerator's dataclass field defaults exactly. */
void waveform_init(waveform_generator_t *wf, uint32_t seed);

bool waveform_is_active(const waveform_generator_t *wf);

void waveform_set_forced_mode(waveform_generator_t *wf, bool forced, activity_mode_t mode);

/* Advances by elapsed_seconds, returns the new heart rate in bpm, floored
 * at 30 and clamped at 255 (the wire format's uint8 ceiling — the Python
 * original never clamps the upper bound since nothing there can push it
 * past 150 + jitter, but this is a real constraint of returning uint8_t,
 * not a speculative guard). */
uint8_t waveform_tick(waveform_generator_t *wf, float elapsed_seconds);

typedef struct {
    float min_cadence_per_sec;
    float max_cadence_per_sec;

    wearable_rng_t rng;
    uint32_t cumulative;
    float fractional;
} step_cadence_model_t;

/* Seeds with project defaults (1.5-2.5 steps/sec) matching
 * StepCadenceModel's dataclass field defaults exactly. */
void step_cadence_init(step_cadence_model_t *steps, uint32_t seed);

/* Advances by elapsed_seconds; returns the new cumulative count and
 * writes this tick's delta to *out_delta. Flat (delta 0) while !active,
 * same as the Python original returning early. */
uint32_t step_cadence_tick(step_cadence_model_t *steps, float elapsed_seconds, bool active,
                            int16_t *out_delta);

#endif /* DOMAIN_WAVEFORM_H */
