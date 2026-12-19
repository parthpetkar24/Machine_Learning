import re
from collections import Counter

import numpy as np

WORD = re.compile(r"[a-z]+")


def tokenize(text: str) -> list[str]:
    return WORD.findall(text.lower())


def count_vector(text: str, vocab_index: dict[str, int]) -> tuple[np.ndarray, int]:
    tokens = tokenize(text)
    vec = np.zeros((1, len(vocab_index)))
    known = 0
    for word, n in Counter(tokens).items():
        if word in vocab_index:
            vec[0, vocab_index[word]] = n
            known += n
    return vec, len(tokens)
