@bdd @login
Feature: Authentication
  As a shopper
  I want to sign in to the store with my credentials
  So that I can browse the catalogue and buy products

  Background:
    Given I am on the SauceDemo login page

  @smoke
  Scenario: Standard user signs in successfully
    When I sign in as "standard_user" with the valid password
    Then I should see the product catalogue with 6 products

  @smoke
  Scenario: Locked out user is refused
    When I sign in as "locked_out_user" with the valid password
    Then I should see the login error "Sorry, this user has been locked out"

  Scenario Outline: Invalid credentials are rejected with a clear message
    When I sign in with username "<username>" and password "<password>"
    Then I should see the login error "<message>"

    Examples: Wrong credentials
      | username      | password       | message                              |
      | standard_user | wrong_password | Username and password do not match   |
      | unknown_user  | secret_sauce   | Username and password do not match   |

    Examples: Missing credentials
      | username      | password       | message                              |
      |               |                | Username is required                 |
      | standard_user |                | Password is required                 |

  Scenario: Signed-in user can log out
    Given I am signed in as a standard user
    When I log out
    Then I should be back on the login page
