from greet import Greeter, shout


def main() raises:
    # region greet
    var greeter = Greeter("Hello")
    print(shout(greeter.greet("Mojo")))
    # endregion greet
