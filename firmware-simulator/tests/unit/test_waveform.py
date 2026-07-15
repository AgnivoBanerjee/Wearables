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
