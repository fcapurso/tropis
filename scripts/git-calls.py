#!/usr/bin/env python3
# Shared machinery: no part of this file is project-owned.
# Read a shell command on stdin. Print as one JSON object
#   calls  each git call it makes at command position with one of the subcommands given as
#          arguments, in order: {"sub": "commit", "words": ["-m", "…"], "dir": "/abs/path"}
#   said   the text of each `git commit` in it, and of a heredoc on its line
#   hidden whether another command runs a `git add` or `git stage` that is not among the
#          calls, as xargs, find -exec or sh -c does
# `words` are what follows the subcommand. `dir` is the folder the call acts on, after a
# cd or pushd before it and git's -C, or null where the text does not say. A variable the
# command sets itself, or that is in the environment, is read. A word holds \x02 where a
# $( … ) stood, whose result nobody knows yet. Print null when the command
# cannot be parsed.
#
# usage: git-calls.py <subcommand>…
#
# What is a command is command-at-position.py's to say; this file adds what each says.

import importlib.util
import json
import os
import re
import sys

sys.dont_write_bytecode = True
_spec = importlib.util.spec_from_file_location(
    'command_at_position',
    os.path.join(os.path.dirname(os.path.abspath(__file__)), 'command-at-position.py'))
cap = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cap)

# Options of git itself that take the next word, beside those the matcher knows.
TAKES_NEXT = cap.CONSUMES_NEXT | {'--git-dir', '--work-tree', '--namespace', '--exec-path'}


_VARIABLE = re.compile(r'\$(?:([A-Za-z_][A-Za-z0-9_]*)|\{([A-Za-z_][A-Za-z0-9_]*)\})')
# Bounded: from each `git` of a long message it would otherwise read to the end.
_COMMIT = re.compile(r'\bgit\b[^\n;&|]{0,300}?\scommit\b')
_ADD = re.compile(r'\bgit\b[^\n;&|]{0,300}?\s(?:add|stage)\b')
# Commands that run a text they are given, so that a `git add` quoted in one is run.
RUNNERS = cap.SHELLS | {'eval', 'xargs', 'find', 'parallel', 'timeout', 'nice'}
UNKNOWN = '\x02'


def resolve(base, target, known):
    """The absolute folder `target` names from `base`, or None where the text cannot say."""
    known = {**known, 'PWD': base}
    target = _VARIABLE.sub(lambda name: known.get(name[1] or name[2]) or name[0], target)
    if base is None or any(mark in target for mark in '$`*?[{' + UNKNOWN):
        return None
    if target == '~' or target.startswith('~/'):
        home = os.environ.get('HOME', '')
        if not home:
            return None
        target = home + target[1:]
    return os.path.normpath(os.path.join(base, target))


def without_redirections(words):
    kept = []
    index = 0
    while index < len(words):
        if set(words[index]) <= set('<>&|') and words[index]:
            if kept and kept[-1].isdigit():
                kept.pop()
            index += 2
            continue
        kept.append(words[index])
        index += 1
    return kept


def git_call(words, current, watched, known):
    """words follow `git`. The call, or None when its subcommand is not watched."""
    place = 0
    while place < len(words) and words[place].startswith('-'):
        word = words[place]
        if word.startswith(('--git-dir', '--work-tree')):
            current = None
        elif word == '-C' and place + 1 < len(words):
            current = resolve(current, words[place + 1], known)
        place += 2 if word in TAKES_NEXT else 1
    if place >= len(words) or words[place] not in watched:
        return None
    return {'sub': words[place], 'words': without_redirections(words[place + 1:]), 'dir': current}


def hides_add(words):
    """Whether a command other than git runs a `git add`: as words of its own, or quoted
    for a shell. A quoted text that only names one, as echo or grep has, does not count."""
    for place, word in enumerate(words):
        if cap.wrapper_name(word) == 'git' and git_call(words[place + 1:], None, {'add', 'stage'}, {}):
            return True
    return bool(words) and cap.wrapper_name(words[0]) in RUNNERS and any(_ADD.search(word) for word in words)


def calls_in(text, current, watched, known, hidden):
    """The calls in `text`. Adds to the list `hidden` what `hides_add` finds."""
    stripped, shells = cap.strip_heredocs(text)
    reduced, inners = cap.extract_substitutions(cap.remove_comments(stripped), UNKNOWN)
    found = []
    for nested in [*inners, *shells]:
        found.extend(calls_in(nested, current, watched, known, hidden))
    tokens = cap.tokenize(reduced.replace('\\\n', ''))
    saved = []
    index = 0
    while index < len(tokens):
        token = tokens[index]
        if token == '(':
            saved.append(current)
        elif token.startswith(')'):
            for _ in token:
                current = saved.pop() if saved else current
        if token in cap.SEPARATORS or token.startswith(')'):
            index += 1
            continue
        end = index
        while end < len(tokens) and tokens[end] not in cap.SEPARATORS and not tokens[end].startswith(')'):
            end += 1
        start = cap.skip_prefix(tokens, index)
        if start < end and tokens[start] == 'git':
            call = git_call(tokens[start + 1:end], current, watched, known)
            if call:
                found.append(call)
        elif start < end and tokens[start] in ('cd', 'pushd', 'popd'):
            words = without_redirections(tokens[start + 1:end])
            follower = tokens[end] if end < len(tokens) else None
            # After `cd x || …` the rest runs only where the cd worked, or where it does not matter.
            plain = (tokens[start] != 'popd' and len(words) == 1 and not words[0].startswith('-')
                     and follower in ('&&', '||', ';', '\n', None))
            current = resolve(current, words[0], known) if plain else None
        elif start == end or tokens[start] == 'export':
            for word in tokens[index:end]:
                if cap.is_assignment(word):
                    name, value = word.split('=', 1)
                    known[name] = _VARIABLE.sub(lambda other: known.get(other[1] or other[2]) or other[0], value)
        elif hides_add(tokens[start:end]):
            hidden.append(True)
        index = max(end, index + 1)
    return found


def without_bodies(text):
    """The text with each heredoc body blanked, every character still in its place, and
    the bodies as (place of the operator, body)."""
    out = list(text)
    bodies = []
    cursor = 0
    while cursor < len(text):
        line_end = text.find('\n', cursor)
        if line_end == -1:
            break
        after = line_end + 1
        for found in cap._HEREDOC.finditer(text[cursor:line_end]):
            word = next(group for group in found.groups()[1:] if group is not None)
            body, end = cap._heredoc_body(text, after - 1, word, found.group(1) == '-')
            if body is not None:
                bodies.append((cursor + found.start(), body))
                out[after:end] = 'x' * (end - after)
                after = end
        cursor = after
    return ''.join(out), bodies


def end_of_command(plain, index):
    """Where the command that reaches `index` ends: at a separator outside quotes and ( … )."""
    quote = ''
    depth = 0
    while index < len(plain):
        char = plain[index]
        if char == '\\' and quote != "'":
            index += 1
        elif quote:
            if char == quote:
                quote = ''
            elif quote == '"' and plain.startswith('$(', index):
                # Its own quotes stand apart from the ones around it.
                try:
                    _, index = cap._command_substitution(plain, index)
                except ValueError:
                    return len(plain)
                continue
        elif char in '\'"':
            quote = char
        elif char == '(':
            depth += 1
        elif char == ')' and depth:
            depth -= 1
        elif char in '\n;&|)' and not depth:
            break
        index += 1
    return index


def commits_said(text):
    """The text of each `git commit`, to the end of that command, and of a heredoc opened
    on its line, which `-F -` reads."""
    plain, bodies = without_bodies(text)
    said = []
    for found in _COMMIT.finditer(plain):
        end = end_of_command(plain, found.end())
        said.append(text[found.end():end])
        line = plain.rfind('\n', 0, found.start()) + 1
        line_end = plain.find('\n', end)
        line_end = len(plain) if line_end == -1 else line_end
        # One inside the command itself is in its text already.
        said.extend(body for place, body in bodies
                    if line <= place < line_end and not (found.end() <= place < end and '\n' in plain[place:end]))
    for body in cap.strip_heredocs(text)[1]:
        said.extend(commits_said(body))
    return said


if __name__ == '__main__':
    command = sys.stdin.read()
    try:
        hidden = []
        calls = calls_in(command, os.getcwd(), set(sys.argv[1:]), dict(os.environ), hidden)
        print(json.dumps({'calls': calls, 'said': commits_said(command), 'hidden': bool(hidden)}))
    except (ValueError, RecursionError):
        print('null')
