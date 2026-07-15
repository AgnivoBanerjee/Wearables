"""Domain layer: waveform generation (HR/step models) and the connection state
machine (idle/advertising/connected/streaming). Pure functions/classes, no I/O —
no sockets, no clocks read directly from the OS (that's ClockSource, a port).

See ../../docs/08_Engineering_Principles_Clean_Architecture.md.
"""
