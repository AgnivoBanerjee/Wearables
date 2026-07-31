idf_component_register(
    SRCS
        "main.c"
        "adapters/ble_gatt_profile.c"
        "adapters/control.pb.c"
        "application/sampling.c"
        "domain/waveform.c"
        "domain/state_machine.c"
        "domain/buffer.c"
    INCLUDE_DIRS "."
    PRIV_REQUIRES bt nvs_flash esp_timer ble_peripheral_sdk nanopb
)
