/* Delivery layer / composition root — mirrors
 * firmware-simulator/delivery/cli.py's job: wire the adapter
 * (ble_gatt_server) to the application layer (sampling) and start
 * everything. Nothing below this file should need to change if the
 * transport or the sampling logic changes independently, same rule as
 * the Python simulator's cli.py.
 */
#include "esp_log.h"
#include "nvs_flash.h"

#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"
#include "host/ble_hs.h"
#include "services/gap/ble_svc_gap.h"

#include "adapters/ble_gatt_server.h"
#include "application/sampling.h"

static const char *TAG = "main";

/* Matches the existing sim-device-001 convention used by the Python
 * simulator/backend/companion app throughout this project, so nothing
 * downstream needs a new device identifier just because the transport
 * changed from mock WebSocket to real BLE. */
static const char *DEVICE_NAME = "sim-device-001";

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

    ble_gatt_server_init(sampling_handle_control_write, sampling_handle_connection_event);
    ble_svc_gap_device_name_set(DEVICE_NAME);

    sampling_init();

    nimble_port_freertos_init(ble_host_task);
}
