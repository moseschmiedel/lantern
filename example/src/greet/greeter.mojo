"""Greeters and helpers that format greetings."""


@fieldwise_init
struct Greeter(Copyable, Movable):
    """Formats greetings with a fixed salutation."""

    var salutation: String
    """Word placed before the name, such as `Hello`."""

    def greet(self, name: String) -> String:
        """Greets one person.

        Args:
            name: Who to greet.

        Returns:
            The salutation, the name, and an exclamation mark.
        """
        return self.salutation + ", " + name + "!"


def shout(text: String) -> String:
    """Repeats a greeting three times.

    Args:
        text: The greeting to repeat.

    Returns:
        `text` three times, separated by spaces.
    """
    return text + " " + text + " " + text
