idf_component_register(
    SRCS "ble_peripheral_sdk.c"
    INCLUDE_DIRS "include"
    PRIV_REQUIRES bt esp_timer
)
