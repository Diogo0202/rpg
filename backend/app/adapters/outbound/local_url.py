"""Endereço alternativo de um provedor externo, aceito só quando aponta para a própria máquina.

Serve aos servidores falsos dos testes. Um endereço de fora é ignorado com erro, para a chave do
provedor nunca ser enviada a outro destino por uma variável de ambiente errada.
"""

from __future__ import annotations

from urllib.parse import urlsplit

LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})


def is_loopback_url(url: str) -> bool:
    parsed = urlsplit(url)
    return (parsed.scheme == "http" and parsed.hostname in LOOPBACK_HOSTS
            and not parsed.username and not parsed.password and not parsed.query and not parsed.fragment)
