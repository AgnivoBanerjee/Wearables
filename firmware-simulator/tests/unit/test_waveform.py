import pytest

from domain.waveform import StepCadenceModel, WaveformGenerator


@pytest.mark.unit
def test_waveform_stays_within_reasonable_range_without_activity():
    wg = WaveformGenerator(seed=1, activity_chance_per_tick=0.0)
    values = [wg.tick(1.0) for _ in range(120)]
    assert all(50 <= v <= 90 for v in values)


@pytest.mark.unit
def test_waveform_is_deterministic_for_same_seed():
    a = WaveformGenerator(seed=7)
    b = WaveformGenerator(seed=7)
    values_a = [a.tick(1.0) for _ in range(50)]
    values_b = [b.tick(1.0) for _ in range(50)]
    assert values_a == values_b


@pytest.mark.unit
def test_step_cadence_flat_when_inactive():
    steps = StepCadenceModel(seed=3)
    cumulative, delta = steps.tick(10.0, active=False)
    assert cumulative == 0
    assert delta == 0


@pytest.mark.unit
def test_step_cadence_increments_when_active():
    steps = StepCadenceModel(seed=3)
    cumulative, delta = steps.tick(10.0, active=True)
    assert cumulative > 0
    assert delta == cumulative


@pytest.mark.unit
def test_forced_workout_mode_ramps_toward_activity_peak_and_sets_is_active():
    wg = WaveformGenerator(seed=1, activity_chance_per_tick=0.0)
    wg.set_forced_mode("workout")
    assert wg.is_active is True
    values = [wg.tick(1.0) for _ in range(60)]
    assert values[-1] > values[0]
    assert values[-1] > 100


@pytest.mark.unit
def test_forced_rest_mode_settles_at_baseline_and_clears_is_active():
    wg = WaveformGenerator(seed=1, activity_chance_per_tick=0.0)
    wg.set_forced_mode("workout")
    for _ in range(30):
        wg.tick(1.0)
    wg.set_forced_mode("rest")
    assert wg.is_active is False
    values = [wg.tick(1.0) for _ in range(60)]
    assert 55 <= values[-1] <= 85


@pytest.mark.unit
def test_forced_sleep_mode_settles_lower_than_rest():
    rest_wg = WaveformGenerator(seed=1, activity_chance_per_tick=0.0)
    rest_wg.set_forced_mode("rest")
    for _ in range(90):
        rest_value = rest_wg.tick(1.0)

    sleep_wg = WaveformGenerator(seed=1, activity_chance_per_tick=0.0)
    sleep_wg.set_forced_mode("sleep")
    for _ in range(90):
        sleep_value = sleep_wg.tick(1.0)

    assert sleep_wg.is_active is False
    assert sleep_value < rest_value


@pytest.mark.unit
def test_forced_mode_can_be_cleared_back_to_natural_behavior():
    wg = WaveformGenerator(seed=1, activity_chance_per_tick=0.0)
    wg.set_forced_mode("workout")
    wg.tick(1.0)
    wg.set_forced_mode(None)
    # Natural behavior with activity_chance_per_tick=0.0 never starts a new
    # epoch, so is_active should reflect the un-forced natural state (False)
    # once a tick actually runs the natural branch instead of the forced one.
    wg.tick(1.0)
    assert wg.is_active is False


@pytest.mark.unit
def test_forced_workout_mode_keeps_step_cadence_active():
    wg = WaveformGenerator(seed=1, activity_chance_per_tick=0.0)
    wg.set_forced_mode("workout")
    wg.tick(1.0)
    steps = StepCadenceModel(seed=1)
    cumulative, _ = steps.tick(5.0, active=wg.is_active)
    assert cumulative > 0
