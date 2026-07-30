#include "domain/waveform.h"

#include <math.h>

/* --- RNG ----------------------------------------------------------------
 * xorshift32 (Marsaglia). Not Mersenne Twister (see waveform.h's header
 * comment on why that's fine here) — chosen for zero library dependency
 * and because each model owns an independent stream, exactly like each
 * Python dataclass owning its own random.Random(seed) instance.
 */
static void rng_seed(wearable_rng_t *rng, uint32_t seed)
{
    /* xorshift's recurrence is undefined at state 0 (it would stay 0
     * forever) -- fall back to a fixed nonzero constant rather than
     * silently producing a degenerate all-zero stream. */
    rng->state = seed != 0 ? seed : 0x9E3779B9u;
}

static uint32_t rng_next_u32(wearable_rng_t *rng)
{
    uint32_t x = rng->state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    rng->state = x;
    return x;
}

static float rng_uniform(wearable_rng_t *rng, float lo, float hi)
{
    float t = (float)rng_next_u32(rng) / (float)UINT32_MAX;
    return lo + t * (hi - lo);
}

/* --- WaveformGenerator ---------------------------------------------------
 */
void waveform_init(waveform_generator_t *wf, uint32_t seed)
{
    wf->baseline_min = 62;
    wf->baseline_max = 75;
    wf->activity_peak = 150;
    wf->activity_chance_per_tick = 0.01f;
    wf->sleep_hr = 52;

    rng_seed(&wf->rng, seed);
    wf->baseline = rng_uniform(&wf->rng, (float)wf->baseline_min, (float)wf->baseline_max);
    wf->current = wf->baseline;
    wf->in_activity = false;
    wf->activity_elapsed = 0.0f;
    wf->activity_duration = 0.0f;
    wf->mode_forced = false;
    wf->forced_mode = ACTIVITY_MODE_REST;
}

bool waveform_is_active(const waveform_generator_t *wf)
{
    return wf->in_activity;
}

void waveform_set_forced_mode(waveform_generator_t *wf, bool forced, activity_mode_t mode)
{
    wf->mode_forced = forced;
    wf->forced_mode = mode;
    if (forced && mode == ACTIVITY_MODE_WORKOUT) {
        wf->in_activity = true;
    } else {
        /* Rest, sleep, or (not reachable on the wire, but handled for
         * completeness) clearing back to natural: none of these are
         * mid-epoch, so reset cleanly rather than leaving a stale
         * in_activity/activity_elapsed from whatever came before — same
         * reasoning as the Python original's set_forced_mode() comment. */
        wf->in_activity = false;
        wf->activity_elapsed = 0.0f;
    }
}

uint8_t waveform_tick(waveform_generator_t *wf, float elapsed_seconds)
{
    float target;

    if (wf->mode_forced && wf->forced_mode == ACTIVITY_MODE_WORKOUT) {
        wf->in_activity = true;
        target = (float)wf->activity_peak;
    } else if (wf->mode_forced && wf->forced_mode == ACTIVITY_MODE_REST) {
        wf->in_activity = false;
        target = wf->baseline;
    } else if (wf->mode_forced && wf->forced_mode == ACTIVITY_MODE_SLEEP) {
        wf->in_activity = false;
        target = (float)wf->sleep_hr;
    } else {
        if (!wf->in_activity && rng_uniform(&wf->rng, 0.0f, 1.0f) < wf->activity_chance_per_tick) {
            wf->in_activity = true;
            wf->activity_elapsed = 0.0f;
            wf->activity_duration = rng_uniform(&wf->rng, 30.0f, 90.0f);
        }

        if (wf->in_activity) {
            wf->activity_elapsed += elapsed_seconds;
            float progress = wf->activity_elapsed / wf->activity_duration;
            if (progress >= 1.0f) {
                wf->in_activity = false;
                target = wf->baseline;
            } else {
                float ramp = progress < 0.5f ? progress * 2.0f : (1.0f - progress) * 2.0f;
                target = wf->baseline + ramp * ((float)wf->activity_peak - wf->baseline);
            }
        } else {
            target = wf->baseline;
        }
    }

    float jitter = rng_uniform(&wf->rng, -1.5f, 1.5f);
    wf->current += (target - wf->current) * 0.3f + jitter;

    long rounded = lroundf(wf->current);
    if (rounded < 30) {
        rounded = 30;
    } else if (rounded > 255) {
        rounded = 255;
    }
    return (uint8_t)rounded;
}

/* --- StepCadenceModel -----------------------------------------------------
 */
void step_cadence_init(step_cadence_model_t *steps, uint32_t seed)
{
    steps->min_cadence_per_sec = 1.5f;
    steps->max_cadence_per_sec = 2.5f;
    rng_seed(&steps->rng, seed);
    steps->cumulative = 0;
    steps->fractional = 0.0f;
}

uint32_t step_cadence_tick(step_cadence_model_t *steps, float elapsed_seconds, bool active,
                            int16_t *out_delta)
{
    if (!active) {
        *out_delta = 0;
        return steps->cumulative;
    }

    float cadence = rng_uniform(&steps->rng, steps->min_cadence_per_sec, steps->max_cadence_per_sec);
    steps->fractional += cadence * elapsed_seconds;
    int32_t delta = (int32_t)steps->fractional; /* truncation toward zero, matches Python's int() */
    steps->fractional -= (float)delta;
    steps->cumulative += (uint32_t)delta;
    *out_delta = (int16_t)delta;
    return steps->cumulative;
}
