"""Domain layer: entities (Reading, Device, Alert) and business rules (threshold
evaluation, aggregate math). No imports from adapters, frameworks, or anything
that touches a database or the network — must be usable with a bare Python
interpreter and nothing else.

See ../../docs/08_Engineering_Principles_Clean_Architecture.md.
"""
