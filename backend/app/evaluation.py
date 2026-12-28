import numpy as np

def log_loss(y_true, probs):
    probs = np.clip(np.asarray(probs), 1e-12, 1)
    probs /= probs.sum(axis=1, keepdims=True)
    return float(-np.mean(np.log(probs[np.arange(len(y_true)), y_true])))

def brier(y_true, probs):
    probs = np.asarray(probs)
    onehot = np.zeros_like(probs)
    onehot[np.arange(len(y_true)), y_true] = 1
    return float(np.mean(np.sum((probs - onehot) ** 2, axis=1)))

def accuracy(y_true, probs):
    preds = np.asarray(probs).argmax(axis=1)
    return float(np.mean(preds == np.asarray(y_true)))
