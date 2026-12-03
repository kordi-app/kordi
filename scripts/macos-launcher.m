#import <AppKit/AppKit.h>

static int showError(NSString *message) {
    [NSApplication sharedApplication];
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"Kordi";
    alert.informativeText = message;
    [alert runModal];
    return EXIT_FAILURE;
}

int main(void) {
    @autoreleasepool {
        NSURL *startURLFile = [NSBundle.mainBundle URLForResource:@"start-url" withExtension:nil];
        NSString *startURL = startURLFile
            ? [NSString stringWithContentsOfURL:startURLFile encoding:NSUTF8StringEncoding error:NULL]
            : nil;
        startURL = [startURL stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
        if (startURL.length == 0) {
            return showError(@"The Kordi web app URL is missing.");
        }

        NSTask *launcher = [[NSTask alloc] init];
        launcher.executableURL = [NSURL fileURLWithPath:@"/usr/bin/open"];
        launcher.arguments = @[@"-n", @"-b", @"com.google.Chrome", @"--args",
                               [@"--app=" stringByAppendingString:startURL]];
        if (![launcher launchAndReturnError:NULL]) {
            return showError(@"Kordi could not launch Google Chrome.");
        }
        [launcher waitUntilExit];
        if (launcher.terminationStatus != 0) {
            return showError(@"Install Google Chrome to open Kordi.");
        }
        return EXIT_SUCCESS;
    }
}
