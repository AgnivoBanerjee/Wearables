/* Delivery layer / composition root — mirrors
 * firmware-simulator/delivery/cli.py's job: wire the adapter
 * (ble_gatt_profile, built on the reusable ble_peripheral_sdk component)
 * to the application layer (sampling) and start everything. Nothing
 * below this file should need to change if the transport or the
 * sampling logic changes independently, same rule as the Python
 * simulator's cli.py.
 */
#include "esp_log.h"
#include "nvs_flash.h"

#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"

#include "adapters/ble_gatt_profile.h"
#include "application/sampling.h"

static const char *TAG = "main";

static void ble_host_task(void *param)
{
    ESP_LOGI(TAG, "BLE host task started");
    nimble_port_run(); /* returns only once nimble_port_stop() is called */
    nimble_port_freertos_deinit();
}

void app_main(void)
{
    /* NVS is required by the NimBLE host for PHY calibration data —
     * same first step every ESP-IDF BLE example starts with. */
    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        ret = nvs_flash_init();
    }
    ESP_ERROR_CHECK(ret);

    ESP_ERROR_CHECK(nimble_port_init());

    /* Device name is now part of ble_gatt_profile.c's own
     * ble_peripheral_sdk_config_t (the "sim-device-001" convention lives
     * there now, alongside the rest of this project's actual GATT
     * profile) rather than a second, separate call here — one fewer
     * thing this composition root needs to know about the BLE stack's
     * internals. */
    ble_gatt_profile_init(sampling_handle_control_write, sampling_handle_connection_event);

    sampling_init();

    nimble_port_freertos_init(ble_host_task);
}
